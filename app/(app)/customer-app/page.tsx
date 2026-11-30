import { PageHeader } from "@/components/layout/page-header";
import { SalonCustomerAppDashboard } from "@/components/features/customer-app/salon-customer-app-dashboard";
import { getSalonCustomerAppDashboard } from "@/lib/actions/customer-apps-salon";
import { requireOrganization } from "@/lib/auth/organization";
import { hasMinimumRole } from "@/lib/permissions/roles";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function SalonCustomerAppPage() {
  const org = await requireOrganization();

  // Do NOT redirect to /dashboard here — in customer_app workspace mode that
  // causes an infinite redirect loop (layout bounces back to /customer-app).
  if (!hasMinimumRole(org.role, "ADMIN")) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Customer app"
          description="App branding, loyalty, deals, and catalog for your mobile customers."
        />
        <div className="rounded-lg border border-dashed px-4 py-10 text-center space-y-3">
          <h2 className="text-lg font-semibold">Admin access required</h2>
          <p className="mx-auto max-w-lg text-sm text-muted-foreground">
            Only the salon owner or admin can manage the Customer app. Switch back to
            Salon POS, or ask an admin to open this page.
          </p>
          <p className="text-xs text-muted-foreground">
            Use the workspace switcher (top / sidebar) to open{" "}
            <strong>Salon POS</strong>, or ask an owner/admin for access.
          </p>
          <Link
            href="/settings"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open Settings
          </Link>
        </div>
      </div>
    );
  }

  let data: Awaited<ReturnType<typeof getSalonCustomerAppDashboard>>;
  try {
    data = await getSalonCustomerAppDashboard();
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not load Customer app";
    return (
      <div className="space-y-6">
        <PageHeader
          title="Customer app"
          description="App branding, loyalty, deals, and catalog for your mobile customers."
        />
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-8 text-center space-y-2">
          <h2 className="text-lg font-semibold">Could not load this page</h2>
          <p className="mx-auto max-w-lg text-sm text-muted-foreground">{message}</p>
          <p className="text-xs text-muted-foreground">
            Refresh the page, or switch to Salon POS and try again.
          </p>
        </div>
      </div>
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
        checklist={data.checklist}
        loyalty={data.loyalty}
        leaderboard={data.leaderboard}
        reels={data.reels}
        appCustomers={data.appCustomers}
        appBookings={data.appBookings}
        appProducts={data.appProducts}
        appDeals={data.appDeals}
        pointTypes={data.pointTypes}
        leaderboardTiers={data.leaderboardTiers}
        pointsHistory={data.pointsHistory}
        notifications={data.notifications}
        services={data.services}
      />
    </div>
  );
}
