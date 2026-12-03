import { AppShell } from "@/components/layout/app-shell";
import { SubscriptionCautionModal } from "@/components/billing/subscription-caution-modal";
import { requireAuth } from "@/lib/auth/session";
import { getActiveOrganization } from "@/lib/auth/organization";
import { hasMinimumRole, ROLE_LABELS } from "@/lib/permissions/roles";
import { getOrgPermissionConfig } from "@/lib/auth/permissions";
import { getOrganizationSubscription, getPlatformAdminFlag } from "@/lib/actions/billing";
import { getAppMode } from "@/lib/marketplace/actions";
import {
  canAccessNavKey,
  canAccessPath,
  getDefaultLandingPath,
  type NavPermissionsConfig,
} from "@/lib/permissions/nav";
import {
  getLinkedStaffProfile,
  isOwnStaffDashboardPath,
} from "@/lib/staff/linked-profile";
import { BRAND } from "@/lib/marketing/brand";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SYNCOPS } from "@/lib/print/syncops";
import { currencyFromCountry } from "@/lib/currency/from-country";
import { runWithCurrency } from "@/lib/currency/runtime.server";
import { parseProductIntent } from "@/lib/auth/account-types";
import {
  pathMatchesWorkspace,
  workspaceLanding,
} from "@/lib/workspaces";

export const metadata: Metadata = {
  title: {
    default: `Dashboard | ${BRAND.name} · ${SYNCOPS.name}`,
    template: `%s | ${BRAND.name} · ${SYNCOPS.name}`,
  },
  robots: { index: false, follow: false },
};

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, org] = await Promise.all([requireAuth(), getActiveOrganization()]);
  if (!org) {
    redirect("/onboarding");
  }
  const { getCustomerAppByOrg } = await import("@/lib/customer-apps/service");
  const [permConfig, billing, isPlatformAdmin, linkedStaff, appMode, customerAppRow] =
    await Promise.all([
      getOrgPermissionConfig(),
      getOrganizationSubscription(),
      getPlatformAdminFlag(),
      getLinkedStaffProfile().catch(() => null),
      getAppMode(),
      getCustomerAppByOrg(org.organizationId).catch(() => null),
    ]);
  const customerAppEnabled = Boolean(
    customerAppRow && customerAppRow.status !== "deactivated"
  );
  const overrides = permConfig.nav;
  const locked = billing?.snapshot.phase === "locked";
  const hasLifetimeAccess =
    billing?.snapshot.phase === "lifetime" ||
    Boolean(billing?.snapshot.lifetimeAccess);

  // When locked, every role must reach /billing (avoid redirect loops)
  const effectiveOverrides: NavPermissionsConfig = locked
    ? {
        ...overrides,
        [org.role]: {
          ...(overrides[org.role] ?? {}),
          billing: true,
        },
      }
    : overrides;

  const myStaffHref = linkedStaff ? `/staff/${linkedStaff.id}` : null;
  const staffNavAllowed = canAccessNavKey(org.role, "staff", effectiveOverrides);

  // If cookie says customer_app but app isn't usable for this user, fall back to salon POS
  // (avoids blank / infinite redirect loops on /customer-app).
  // Note: do not cookies().set() here — Next.js forbids cookie writes during layout render.
  const canManageCustomerApp = hasMinimumRole(org.role, "ADMIN");
  const effectiveAppMode =
    appMode === "customer_app" && (!customerAppEnabled || !canManageCustomerApp)
      ? "saas"
      : appMode;

  let landingPath =
    effectiveAppMode === "marketplace"
      ? "/marketplace"
      : effectiveAppMode === "customer_app"
        ? "/customer-app"
        : locked
          ? "/billing"
          : getDefaultLandingPath(org.role, effectiveOverrides);

  // Staff login with a linked salon profile lands on their own dashboard.
  if (
    effectiveAppMode === "saas" &&
    !locked &&
    myStaffHref &&
    (org.role === "STAFF" || !staffNavAllowed)
  ) {
    landingPath = myStaffHref;
  }

  const headerList = await headers();
  const pathname = headerList.get("x-pathname") ?? "";
  const onMarketplace =
    pathname === "/marketplace" || pathname.startsWith("/marketplace/");
  const onCustomerApp =
    pathname === "/customer-app" || pathname.startsWith("/customer-app/");
  const onBilling =
    pathname.startsWith("/billing") ||
    pathname.startsWith("/platform") ||
    onMarketplace ||
    onCustomerApp;
  const onOwnStaffDashboard = isOwnStaffDashboardPath(pathname, linkedStaff?.id);

  if (locked && !onBilling) {
    redirect("/billing");
  }

  // Customer app route — only when enabled + this user can manage it
  if (onCustomerApp && (!customerAppEnabled || !canManageCustomerApp) && !locked) {
    redirect(workspaceLanding("saas"));
  }

  // Keep cookie mode and URL in sync (prevents App chrome + Salon dashboard).
  if (
    pathname &&
    !locked &&
    !pathMatchesWorkspace(pathname, effectiveAppMode)
  ) {
    redirect(workspaceLanding(effectiveAppMode));
  }

  // Server-side feature gate (not only client NavRouteGuard)
  if (
    pathname &&
    !locked &&
    !onBilling &&
    !onOwnStaffDashboard &&
    !canAccessPath(org.role, pathname, effectiveOverrides)
  ) {
    redirect(landingPath);
  }

  // /staff directory without staff nav → own dashboard if linked
  if (
    effectiveAppMode === "saas" &&
    pathname === "/staff" &&
    !locked &&
    !staffNavAllowed &&
    myStaffHref
  ) {
    redirect(myStaffHref);
  }

  return runWithCurrency(currencyFromCountry(org.country), () => (
    <AppShell
      organizationName={org.organizationName || BRAND.name}
      organizationCountry={org.country}
      userEmail={user.email}
      userRole={ROLE_LABELS[org.role]}
      memberRole={org.role}
      navOverrides={effectiveOverrides}
      landingPath={landingPath}
      myStaffHref={myStaffHref}
      showPlatformBilling={isPlatformAdmin}
      subscriptionLocked={Boolean(locked)}
      hasLifetimeAccess={hasLifetimeAccess}
      appMode={effectiveAppMode}
      productIntent={parseProductIntent(user.user_metadata?.product_intent) ?? "both"}
      customerAppEnabled={customerAppEnabled}
    >
      {billing &&
        !hasLifetimeAccess &&
        (billing.snapshot.phase === "grace" || billing.snapshot.phase === "locked") && (
          <SubscriptionCautionModal
            snapshot={billing.snapshot}
            orgName={billing.orgName}
          />
        )}
      {children}
    </AppShell>
  ));
}
