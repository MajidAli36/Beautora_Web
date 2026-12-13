import { jsonCached, jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import { listAppDeals } from "@/lib/customer-apps/domain";
import { resolveCustomerAppMediaUrl } from "@/lib/storage/customer-app-media";

export const revalidate = 15;

/** GET — published customer-app deals only. */
export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  if (!ctx.settings.features.deals) {
    return jsonError("Deals feature is disabled", 403);
  }

  const deals = await listAppDeals(ctx.app.id, true);
  const now = Date.now();
  const active = deals.filter((d) => {
    if (d.starts_at && new Date(d.starts_at).getTime() > now) return false;
    if (d.ends_at && new Date(d.ends_at).getTime() < now) return false;
    return true;
  });

  const { aggregatesForTargets } = await import("@/lib/customer-apps/reviews");
  const aggs = await aggregatesForTargets(
    ctx.app.id,
    "deal",
    active.map((d) => d.id)
  ).catch(() => new Map());

  const mapped = await Promise.all(
    active.map(async (d) => {
      const agg = aggs.get(d.id);
      return {
        id: d.id,
        title: d.title,
        description: d.description,
        discountPercent: d.discount_percent,
        discountAmount: d.discount_amount,
        imageUrl: (await resolveCustomerAppMediaUrl(d.image_url)) ?? d.image_url,
        startsAt: d.starts_at,
        endsAt: d.ends_at,
        appProductId: d.app_product_id,
        serviceId: d.service_id,
        avgRating: agg?.avg_rating ?? 0,
        ratingCount: agg?.rating_count ?? 0,
      };
    })
  );
  return jsonCached({ deals: mapped });
}
