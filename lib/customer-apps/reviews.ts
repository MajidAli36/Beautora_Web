import "server-only";

import { caAdmin } from "@/lib/customer-apps/admin";
import type {
  AppReview,
  ReviewStatus,
  ReviewTargetType,
} from "@/lib/customer-apps/review-types";

export type {
  AppReview,
  ReviewStatus,
  ReviewTargetType,
} from "@/lib/customer-apps/review-types";
export { targetTypeLabel } from "@/lib/customer-apps/review-types";

export type ReviewAggregate = {
  target_type: ReviewTargetType;
  target_id: string;
  avg_rating: number;
  rating_count: number;
};

const REVIEW_SELECT =
  "id, customer_app_id, organization_id, target_type, target_id, target_name, rating, comment, status, app_customer_id, crm_customer_id, sale_id, created_by, reviewer_name, created_at";

export async function listAppReviews(
  customerAppId: string,
  opts?: { status?: ReviewStatus | "all"; limit?: number }
): Promise<AppReview[]> {
  const admin = caAdmin();
  let q = admin
    .from("customer_app_reviews")
    .select(REVIEW_SELECT)
    .eq("customer_app_id", customerAppId)
    .order("created_at", { ascending: false })
    .limit(opts?.limit ?? 200);
  if (opts?.status && opts.status !== "all") {
    q = q.eq("status", opts.status);
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as AppReview[];
}

export async function listReviewsForSale(
  customerAppId: string,
  saleId: string
): Promise<AppReview[]> {
  const admin = caAdmin();
  const { data, error } = await admin
    .from("customer_app_reviews")
    .select(REVIEW_SELECT)
    .eq("customer_app_id", customerAppId)
    .eq("sale_id", saleId);
  if (error) throw new Error(error.message);
  return (data ?? []) as AppReview[];
}

export async function listPublishedReviewsForTarget(
  customerAppId: string,
  targetType: ReviewTargetType,
  targetId: string,
  limit = 50
): Promise<AppReview[]> {
  const admin = caAdmin();
  const { data, error } = await admin
    .from("customer_app_reviews")
    .select(REVIEW_SELECT)
    .eq("customer_app_id", customerAppId)
    .eq("target_type", targetType)
    .eq("target_id", targetId)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as AppReview[];
}

export async function aggregatesForTargets(
  customerAppId: string,
  targetType: ReviewTargetType,
  targetIds: string[]
): Promise<Map<string, ReviewAggregate>> {
  const map = new Map<string, ReviewAggregate>();
  if (targetIds.length === 0) return map;
  const admin = caAdmin();
  const { data, error } = await admin
    .from("customer_app_reviews")
    .select("target_id, rating")
    .eq("customer_app_id", customerAppId)
    .eq("target_type", targetType)
    .eq("status", "published")
    .in("target_id", targetIds);
  if (error) throw new Error(error.message);
  const buckets = new Map<string, { sum: number; count: number }>();
  for (const row of data ?? []) {
    const id = String((row as { target_id: string }).target_id);
    const rating = Number((row as { rating: number }).rating) || 0;
    const b = buckets.get(id) || { sum: 0, count: 0 };
    b.sum += rating;
    b.count += 1;
    buckets.set(id, b);
  }
  for (const [id, b] of buckets) {
    map.set(id, {
      target_type: targetType,
      target_id: id,
      avg_rating: b.count ? Math.round((b.sum / b.count) * 10) / 10 : 0,
      rating_count: b.count,
    });
  }
  return map;
}

export async function upsertSaleReview(input: {
  customerAppId: string;
  organizationId: string;
  saleId: string;
  targetType: ReviewTargetType;
  targetId: string;
  targetName: string;
  rating: number;
  comment?: string;
  crmCustomerId?: string | null;
  createdBy?: string | null;
  reviewerName?: string;
}): Promise<AppReview> {
  const rating = Math.min(5, Math.max(1, Math.round(input.rating)));
  const admin = caAdmin();
  const { data: existing } = await admin
    .from("customer_app_reviews")
    .select("id")
    .eq("sale_id", input.saleId)
    .eq("target_type", input.targetType)
    .eq("target_id", input.targetId)
    .maybeSingle();

  if (existing?.id) {
    const { data, error } = await admin
      .from("customer_app_reviews")
      .update({
        rating,
        comment: input.comment?.trim() || "",
        target_name: input.targetName.trim() || "Item",
        status: "published",
        reviewer_name: input.reviewerName?.trim() || "",
        crm_customer_id: input.crmCustomerId || null,
      })
      .eq("id", existing.id)
      .select(REVIEW_SELECT)
      .single();
    if (error) throw new Error(error.message);
    return data as AppReview;
  }

  const { data, error } = await admin
    .from("customer_app_reviews")
    .insert({
      customer_app_id: input.customerAppId,
      organization_id: input.organizationId,
      target_type: input.targetType,
      target_id: input.targetId,
      target_name: input.targetName.trim() || "Item",
      rating,
      comment: input.comment?.trim() || "",
      status: "published",
      sale_id: input.saleId,
      crm_customer_id: input.crmCustomerId || null,
      created_by: input.createdBy || null,
      reviewer_name: input.reviewerName?.trim() || "",
    })
    .select(REVIEW_SELECT)
    .single();
  if (error) throw new Error(error.message);
  return data as AppReview;
}

export async function createAppCustomerReview(input: {
  customerAppId: string;
  organizationId: string;
  appCustomerId: string;
  targetType: ReviewTargetType;
  targetId: string;
  targetName: string;
  rating: number;
  comment?: string;
  reviewerName?: string;
  saleId?: string | null;
}): Promise<AppReview> {
  const rating = Math.min(5, Math.max(1, Math.round(input.rating)));
  const admin = caAdmin();
  const { data: existing } = await admin
    .from("customer_app_reviews")
    .select("id")
    .eq("customer_app_id", input.customerAppId)
    .eq("app_customer_id", input.appCustomerId)
    .eq("target_type", input.targetType)
    .eq("target_id", input.targetId)
    .maybeSingle();

  if (existing?.id) {
    const { data, error } = await admin
      .from("customer_app_reviews")
      .update({
        rating,
        comment: input.comment?.trim() || "",
        target_name: input.targetName.trim() || "Item",
        status: "published",
        reviewer_name: input.reviewerName?.trim() || "",
        ...(input.saleId ? { sale_id: input.saleId } : {}),
      })
      .eq("id", existing.id)
      .select(REVIEW_SELECT)
      .single();
    if (error) throw new Error(error.message);
    return data as AppReview;
  }

  const { data, error } = await admin
    .from("customer_app_reviews")
    .insert({
      customer_app_id: input.customerAppId,
      organization_id: input.organizationId,
      target_type: input.targetType,
      target_id: input.targetId,
      target_name: input.targetName.trim() || "Item",
      rating,
      comment: input.comment?.trim() || "",
      status: "published",
      app_customer_id: input.appCustomerId,
      reviewer_name: input.reviewerName?.trim() || "",
      sale_id: input.saleId || null,
    })
    .select(REVIEW_SELECT)
    .single();
  if (error) throw new Error(error.message);
  return data as AppReview;
}

export async function setReviewStatus(
  reviewId: string,
  customerAppId: string,
  status: ReviewStatus
): Promise<void> {
  const admin = caAdmin();
  const { error } = await admin
    .from("customer_app_reviews")
    .update({ status })
    .eq("id", reviewId)
    .eq("customer_app_id", customerAppId);
  if (error) throw new Error(error.message);
}

export async function deleteAppReview(
  reviewId: string,
  customerAppId: string
): Promise<void> {
  const admin = caAdmin();
  const { error } = await admin
    .from("customer_app_reviews")
    .delete()
    .eq("id", reviewId)
    .eq("customer_app_id", customerAppId);
  if (error) throw new Error(error.message);
}
