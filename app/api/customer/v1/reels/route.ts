import { jsonCached, jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import { listReelsForApp } from "@/lib/customer-apps/engagement";
import { resolveCustomerAppMediaUrl } from "@/lib/storage/customer-app-media";

export const revalidate = 15;

/** TikTok-style published reels for the customer app. */
export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const reels = await listReelsForApp(ctx.app.id, { publishedOnly: true });
  const mapped = await Promise.all(
    reels.map(async (r) => ({
      id: r.id,
      title: r.title,
      caption: r.caption,
      videoUrl: (await resolveCustomerAppMediaUrl(r.video_url)) ?? r.video_url,
      posterUrl: (await resolveCustomerAppMediaUrl(r.poster_url)) ?? r.poster_url,
      productId: r.product_id,
      serviceId: r.service_id,
      sortOrder: r.sort_order,
    }))
  );
  return jsonCached({ reels: mapped });
}
