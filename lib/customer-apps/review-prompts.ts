import "server-only";

import { caAdmin } from "@/lib/customer-apps/admin";
import type { ReviewTargetType } from "@/lib/customer-apps/review-types";

export type ReviewPromptItem = {
  targetType: ReviewTargetType;
  targetId: string;
  targetName: string;
};

export type ReviewPrompt = {
  id: string;
  customer_app_id: string;
  organization_id: string;
  app_customer_id: string;
  crm_customer_id: string | null;
  sale_id: string | null;
  status: "pending" | "completed" | "dismissed";
  items: ReviewPromptItem[];
  created_at: string;
  resolved_at: string | null;
};

function parseItems(raw: unknown): ReviewPromptItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((row) => {
      const r = row as Record<string, unknown>;
      const targetType = String(r.targetType || "") as ReviewTargetType;
      const targetId = String(r.targetId || "");
      const targetName = String(r.targetName || "Item");
      if (!targetId || !targetType) return null;
      return { targetType, targetId, targetName };
    })
    .filter(Boolean) as ReviewPromptItem[];
}

function mapRow(row: Record<string, unknown>): ReviewPrompt {
  return {
    id: String(row.id),
    customer_app_id: String(row.customer_app_id),
    organization_id: String(row.organization_id),
    app_customer_id: String(row.app_customer_id),
    crm_customer_id: (row.crm_customer_id as string) || null,
    sale_id: (row.sale_id as string) || null,
    status: row.status as ReviewPrompt["status"],
    items: parseItems(row.items),
    created_at: String(row.created_at),
    resolved_at: (row.resolved_at as string) || null,
  };
}

export async function createSaleReviewPrompt(input: {
  customerAppId: string;
  organizationId: string;
  appCustomerId: string;
  crmCustomerId?: string | null;
  saleId: string;
  items: ReviewPromptItem[];
}): Promise<ReviewPrompt | null> {
  if (!input.items.length) return null;
  const admin = caAdmin();

  const { data: existing } = await admin
    .from("customer_app_review_prompts")
    .select("*")
    .eq("sale_id", input.saleId)
    .maybeSingle();
  if (existing) return mapRow(existing as Record<string, unknown>);

  const { data, error } = await admin
    .from("customer_app_review_prompts")
    .insert({
      customer_app_id: input.customerAppId,
      organization_id: input.organizationId,
      app_customer_id: input.appCustomerId,
      crm_customer_id: input.crmCustomerId || null,
      sale_id: input.saleId,
      status: "pending",
      items: input.items,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return mapRow(data as Record<string, unknown>);
}

export async function getPendingReviewPromptForCustomer(
  customerAppId: string,
  appCustomerId: string
): Promise<ReviewPrompt | null> {
  const admin = caAdmin();
  const { data, error } = await admin
    .from("customer_app_review_prompts")
    .select("*")
    .eq("customer_app_id", customerAppId)
    .eq("app_customer_id", appCustomerId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapRow(data as Record<string, unknown>);
}

export async function resolveReviewPrompt(
  promptId: string,
  customerAppId: string,
  appCustomerId: string,
  status: "completed" | "dismissed"
): Promise<void> {
  const admin = caAdmin();
  const { error } = await admin
    .from("customer_app_review_prompts")
    .update({ status, resolved_at: new Date().toISOString() })
    .eq("id", promptId)
    .eq("customer_app_id", customerAppId)
    .eq("app_customer_id", appCustomerId)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
}
