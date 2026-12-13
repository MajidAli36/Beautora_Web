import { jsonCached, jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import { listAppProducts } from "@/lib/customer-apps/domain";
import { resolveCustomerAppMediaUrl } from "@/lib/storage/customer-app-media";

export const revalidate = 15;

/** GET — published app catalog (separate from POS / marketplace). */
export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);
  if (!ctx.settings.features.product_catalog) {
    return jsonError("Product catalog feature is disabled", 403);
  }

  const products = await listAppProducts(ctx.app.id, true);
  const { aggregatesForTargets } = await import("@/lib/customer-apps/reviews");
  const aggs = await aggregatesForTargets(
    ctx.app.id,
    "app_product",
    products.map((p) => p.id)
  ).catch(() => new Map());
  const mapped = await Promise.all(
    products.map(async (p) => {
      const agg = aggs.get(p.id);
      return {
        id: p.id,
        organizationId: p.organization_id,
        title: p.title,
        name: p.title,
        description: p.description,
        price: p.price,
        retail_price: p.price,
        imageUrl: (await resolveCustomerAppMediaUrl(p.image_url)) ?? p.image_url,
        stock_quantity: null,
        product_kind: "app",
        sku: null,
        posProductId: p.pos_product_id,
        avgRating: agg?.avg_rating ?? 0,
        ratingCount: agg?.rating_count ?? 0,
      };
    })
  );
  return jsonCached({ products: mapped });
}
