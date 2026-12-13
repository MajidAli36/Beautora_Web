import { NextResponse } from "next/server";
import {
  jsonCached,
  jsonError,
  resolveCustomerAppRequest,
} from "@/lib/customer-apps/api";
import { bearerFromRequest, resolveSessionToken } from "@/lib/customer-apps/auth";
import {
  createAppCustomerReview,
  listPublishedReviewsForTarget,
  type ReviewTargetType,
} from "@/lib/customer-apps/reviews";

export const dynamic = "force-dynamic";

const TARGETS = new Set<ReviewTargetType>([
  "service",
  "app_product",
  "deal",
  "pos_product",
]);

/** GET — published reviews for a target (product / deal / service). */
export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const url = new URL(request.url);
  const targetType = url.searchParams.get("targetType") as ReviewTargetType | null;
  const targetId = url.searchParams.get("targetId");
  if (!targetType || !TARGETS.has(targetType) || !targetId) {
    return jsonError("targetType and targetId are required", 400);
  }

  const reviews = await listPublishedReviewsForTarget(
    ctx.app.id,
    targetType,
    targetId,
    40
  );
  const sum = reviews.reduce((s, r) => s + r.rating, 0);
  return jsonCached({
    avgRating: reviews.length
      ? Math.round((sum / reviews.length) * 10) / 10
      : 0,
    ratingCount: reviews.length,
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
}

/** POST — logged-in app customer leaves / updates a review. */
export async function POST(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const session = await resolveSessionToken(
    ctx.app.id,
    bearerFromRequest(request)
  );
  if (!session.ok) return jsonError(session.error, session.status);

  let body: {
    targetType?: string;
    targetId?: string;
    targetName?: string;
    rating?: number;
    comment?: string;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const targetType = body.targetType as ReviewTargetType;
  if (!TARGETS.has(targetType) || !body.targetId) {
    return jsonError("targetType and targetId are required", 400);
  }
  const rating = Number(body.rating);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return jsonError("rating must be 1–5", 400);
  }

  const c = session.customer;
  const name = c.fullName || c.firstName || "Customer";

  try {
    const review = await createAppCustomerReview({
      customerAppId: ctx.app.id,
      organizationId: ctx.app.organization_id,
      appCustomerId: c.id,
      targetType,
      targetId: body.targetId,
      targetName: body.targetName || "Item",
      rating,
      comment: body.comment,
      reviewerName: name,
    });
    return NextResponse.json({
      success: true,
      review: {
        id: review.id,
        rating: review.rating,
        comment: review.comment,
      },
    });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Could not save review", 400);
  }
}
