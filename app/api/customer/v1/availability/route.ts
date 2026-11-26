import { jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import { getPublicAvailableSlots } from "@/lib/actions/scheduling";
import { caAdmin } from "@/lib/customer-apps/admin";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/customer/v1/availability
 * Query: organizationId, date (YYYY-MM-DD), staffId, serviceIds (comma-separated)
 * Returns open + booked slots for the selected stylist so the app can mark times.
 */
export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  if (!ctx.settings.features.online_appointments) {
    return jsonError("Online appointments feature is disabled", 403);
  }

  const url = new URL(request.url);
  const organizationId = String(url.searchParams.get("organizationId") || "");
  const date = String(url.searchParams.get("date") || "");
  const staffId = String(url.searchParams.get("staffId") || "");
  const serviceIds = String(url.searchParams.get("serviceIds") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!organizationId || !ctx.organizationIds.includes(organizationId)) {
    return jsonError("Salon not assigned to this app", 403);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return jsonError("date must be YYYY-MM-DD", 400);
  }
  if (!staffId) return jsonError("staffId is required", 400);
  if (!serviceIds.length) return jsonError("serviceIds required", 400);

  const admin = caAdmin();
  const { data: org } = await admin
    .from("organizations")
    .select("slug")
    .eq("id", organizationId)
    .maybeSingle();
  if (!org?.slug) return jsonError("Salon not found", 404);

  const slots = await getPublicAvailableSlots(
    org.slug as string,
    date,
    staffId,
    serviceIds
  );

  return NextResponse.json({
    date,
    staffId,
    slots: slots.map((s) => ({
      iso: s.iso,
      label: s.label,
      staffId: s.staffId,
      staffName: s.staffName,
      available: s.available,
      booked: !s.available,
    })),
  });
}
