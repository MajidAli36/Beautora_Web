import { PageHeader } from "@/components/layout/page-header";
import { SalonCustomerAppDashboard } from "@/components/features/customer-app/salon-customer-app-dashboard";
import { getSalonCustomerAppDashboard } from "@/lib/actions/customer-apps-salon";
import { requireOrganization } from "@/lib/auth/organization";
import { hasMinimumRole } from "@/lib/permissions/roles";
import Link from "next/link";

export const dynamic = "force-dynamic";

function CustomerAppShell({
  title = "Customer app",
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description="App branding, loyalty, deals, and catalog for your mobile customers."
      />
      {children}
    </div>
  );
}

export default async function SalonCustomerAppPage() {
  let org: Awaited<ReturnType<typeof requireOrganization>>;
  try {
    org = await requireOrganization();
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Could not load your salon workspace.";
    return (
      <CustomerAppShell>
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-8 text-center space-y-3">
          <h2 className="text-lg font-semibold">Sign-in workspace error</h2>
          <p className="mx-auto max-w-lg text-sm text-muted-foreground">{message}</p>
          <Link
            href="/login"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Back to login
          </Link>
        </div>
      </CustomerAppShell>
    );
  }

  // Do NOT redirect to /dashboard here — in customer_app workspace mode that
  // causes an infinite redirect loop (layout bounces back to /customer-app).
  if (!hasMinimumRole(org.role, "ADMIN")) {
    return (
      <CustomerAppShell>
        <div className="rounded-lg border border-dashed px-4 py-10 text-center space-y-3">
          <h2 className="text-lg font-semibold">Admin access required</h2>
          <p className="mx-auto max-w-lg text-sm text-muted-foreground">
            Only the salon owner or admin can manage the Customer app. Use the
            workspace switcher to open Salon POS, or ask an admin for access.
          </p>
          <Link
            href="/settings"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open Settings
          </Link>
        </div>
      </CustomerAppShell>
    );
  }

  let data: Awaited<ReturnType<typeof getSalonCustomerAppDashboard>>;
  try {
    data = await getSalonCustomerAppDashboard();
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not load Customer app";
    return (
      <CustomerAppShell>
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-8 text-center space-y-3">
          <h2 className="text-lg font-semibold">Could not load this page</h2>
          <p className="mx-auto max-w-lg text-sm text-muted-foreground">{message}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link
              href="/customer-app"
              className="inline-flex h-9 items-center justify-center rounded-lg border px-4 text-sm font-medium"
            >
              Retry
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              Open Salon POS
            </Link>
          </div>
        </div>
      </CustomerAppShell>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer app"
        description="App customers, bookings, catalog, deals, points, and leaderboard rewards — separate from salon CRM and marketplace. Bookings still use the shared appointments engine."
      />
      <SalonCustomerAppDashboard
        app={data.app}
        initialDraft={data.config?.draft ?? null}
        checklist={data.checklist ?? []}
        loyalty={data.loyalty}
        leaderboard={data.leaderboard}
        reels={data.reels ?? []}
        appCustomers={data.appCustomers ?? []}
        appBookings={data.appBookings ?? []}
        appProducts={data.appProducts ?? []}
        appDeals={data.appDeals ?? []}
        pointTypes={data.pointTypes ?? []}
        leaderboardTiers={data.leaderboardTiers ?? []}
        pointsHistory={data.pointsHistory ?? []}
        notifications={data.notifications ?? []}
        reviews={data.reviews ?? []}
        reelComments={data.reelComments ?? []}
        services={data.services ?? []}
      />
    </div>
  );
}
