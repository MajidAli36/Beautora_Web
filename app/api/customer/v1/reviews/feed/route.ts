import {
  jsonCached,
  jsonError,
  resolveCustomerAppRequest,
} from "@/lib/customer-apps/api";
import { listAppReviews } from "@/lib/customer-apps/reviews";

export const revalidate = 30;

/** GET — recent published reviews for the customer app feed. */
export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  try {
    const reviews = await listAppReviews(ctx.app.id, {
      status: "published",
      limit: 40,
    });
    return jsonCached({
      reviews: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        reviewerName: r.reviewer_name || "Customer",
        createdAt: r.created_at,
        targetType: r.target_type,
        targetId: r.target_id,
        targetName: r.target_name,
      })),
    });
  } catch {
    return jsonCached({ reviews: [] });
  }
}
