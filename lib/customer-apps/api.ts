import { NextResponse } from "next/server";
import { customerApiCorsHeaders } from "@/lib/customer-apps/cors";
import { resolvePublishedAppContext } from "@/lib/customer-apps/service";
import { createAdminClient } from "@/lib/supabase/admin";

function mergeHeaders(
  base: HeadersInit | undefined,
  request?: Request
): HeadersInit {
  if (!request) return base || {};
  return { ...(base || {}), ...customerApiCorsHeaders(request) };
}

export function jsonError(message: string, status: number, request?: Request) {
  return NextResponse.json(
    { error: message },
    { status, headers: mergeHeaders(undefined, request) }
  );
}

/** Short-lived edge/CDN cache for published catalog endpoints. */
export function jsonCached(
  data: unknown,
  maxAgeSeconds = 60,
  request?: Request
) {
  return NextResponse.json(data, {
    headers: mergeHeaders(
      {
        "Cache-Control": `public, s-maxage=${maxAgeSeconds}, stale-while-revalidate=${maxAgeSeconds * 2}`,
      },
      request
    ),
  });
}

/** Normalize phone for exact lookup — rejects short/partial probes. */
export function requireLookupPhone(raw: string | null | undefined): {
  phone: string;
} | { error: string; status: number } {
  const digits = (raw ?? "").replace(/[^\d+]/g, "").trim();
  const digitCount = digits.replace(/\D/g, "").length;
  if (digitCount < 10) {
    return { error: "phone must include at least 10 digits", status: 400 };
  }
  return { phone: digits };
}

/** Resolve client app from `x-beautora-app-slug` or `?app=` — never trust client-supplied org IDs. */
export async function resolveCustomerAppRequest(request: Request) {
  const url = new URL(request.url);
  const slug =
    request.headers.get("x-beautora-app-slug")?.trim() ||
    url.searchParams.get("app")?.trim() ||
    "";
  if (!slug) return { error: "Missing app slug (x-beautora-app-slug or ?app=)", status: 400 as const };
  const ctx = await resolvePublishedAppContext(slug);
  if ("error" in ctx) return ctx;
  return ctx;
}

export async function listScopedSalons(organizationIds: string[]) {
  const admin = createAdminClient();
  const [{ data: orgs }, { data: accounts }] = await Promise.all([
    admin
      .from("organizations")
      .select(
        "id, name, slug, city, address, phone, email, whatsapp_phone, tagline, arrival_notes, business_hours, public_booking_enabled, logo_path, booking_advance_amount, booking_advance_percent, booking_payment_instructions"
      )
      .in("id", organizationIds)
      .eq("public_booking_enabled", true),
    admin
      .from("organization_payment_accounts")
      .select(
        "id, organization_id, account_type, label, account_title, account_number, bank_name, extra_note, is_active, sort_order"
      )
      .in("organization_id", organizationIds)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const accountsByOrg = new Map<string, typeof accounts>();
  for (const row of accounts ?? []) {
    const list = accountsByOrg.get(row.organization_id) ?? [];
    list.push(row);
    accountsByOrg.set(row.organization_id, list);
  }

  return (orgs ?? []).map((org) => ({
    ...org,
    payment_accounts: (accountsByOrg.get(org.id) ?? []).map((a) => ({
      id: a.id,
      account_type: a.account_type,
      label: a.label,
      account_title: a.account_title,
      account_number: a.account_number,
      bank_name: a.bank_name,
      extra_note: a.extra_note,
      sort_order: a.sort_order,
    })),
  }));
}

export async function listScopedServices(organizationIds: string[]) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("services")
    .select(
      "id, organization_id, name, description, duration_minutes, price, loyalty_points, category_id"
    )
    .in("organization_id", organizationIds)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("name")
    .limit(500);
  return data ?? [];
}

export async function listScopedProducts(organizationIds: string[]) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("products")
    .select(
      "id, organization_id, name, description, retail_price, stock_quantity, product_kind, sku"
    )
    .in("organization_id", organizationIds)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("name")
    .limit(500);
  return data ?? [];
}

/** Online-bookable stylists for orgs assigned to the customer app. */
export async function listScopedStaff(organizationIds: string[]) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("staff")
    .select("id, organization_id, full_name, job_title, online_booking_enabled")
    .in("organization_id", organizationIds)
    .eq("is_active", true)
    .eq("online_booking_enabled", true)
    .is("deleted_at", null)
    .order("full_name")
    .limit(500);
  return data ?? [];
}
