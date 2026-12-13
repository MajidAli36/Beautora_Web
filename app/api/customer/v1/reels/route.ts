import { jsonCached, jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import { bearerFromRequest, resolveSessionToken } from "@/lib/customer-apps/auth";
import { listReelsForApp } from "@/lib/customer-apps/engagement";
import { getReelEngagementStats } from "@/lib/customer-apps/reel-engagement";
import { resolveCustomerAppMediaUrl } from "@/lib/storage/customer-app-media";

export const revalidate = 15;

/** TikTok-style published reels for the customer app. */
export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const session = await resolveSessionToken(
    ctx.app.id,
    bearerFromRequest(request)
  );
  const appCustomerId = session.ok ? session.customer.id : null;

  const reels = await listReelsForApp(ctx.app.id, { publishedOnly: true });
  const stats = await getReelEngagementStats(
    ctx.app.id,
    reels.map((r) => r.id),
    appCustomerId
  ).catch(
    () =>
      new Map<
        string,
        { likeCount: number; commentCount: number; likedByMe: boolean }
      >()
  );

  const mapped = await Promise.all(
    reels.map(async (r) => {
      const s = stats.get(r.id) || {
        likeCount: 0,
        commentCount: 0,
        likedByMe: false,
      };
      return {
        id: r.id,
        title: r.title,
        caption: r.caption,
        videoUrl: (await resolveCustomerAppMediaUrl(r.video_url)) ?? r.video_url,
        posterUrl: (await resolveCustomerAppMediaUrl(r.poster_url)) ?? r.poster_url,
        productId: r.product_id,
        serviceId: r.service_id,
        sortOrder: r.sort_order,
        likeCount: s.likeCount,
        commentCount: s.commentCount,
        likedByMe: s.likedByMe,
      };
    })
  );
  return jsonCached({ reels: mapped });
}
