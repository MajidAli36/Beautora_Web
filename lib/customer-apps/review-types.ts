/** Shared review types (safe for client + server). */

export type ReviewTargetType = "service" | "app_product" | "deal" | "pos_product";
export type ReviewStatus = "published" | "hidden" | "pending";

export type AppReview = {
  id: string;
  customer_app_id: string;
  organization_id: string;
  target_type: ReviewTargetType;
  target_id: string;
  target_name: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  app_customer_id: string | null;
  crm_customer_id: string | null;
  sale_id: string | null;
  created_by: string | null;
  reviewer_name: string;
  created_at: string;
};

export function targetTypeLabel(t: ReviewTargetType | string): string {
  switch (t) {
    case "service":
      return "Service";
    case "app_product":
      return "App product";
    case "deal":
      return "Deal";
    case "pos_product":
      return "POS product";
    default:
      return String(t);
  }
}
