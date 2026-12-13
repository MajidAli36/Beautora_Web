"use server";

import { requireOrganization } from "@/lib/auth/organization";
import { checkAction } from "@/lib/auth/permissions";
import { getCustomerAppByOrg } from "@/lib/customer-apps/service";
import {
  awardLoyaltyPoints,
  getLoyaltyBalance,
  getLoyaltyRules,
  type LoyaltyRules,
} from "@/lib/customer-apps/engagement";
import { redeemLoyaltyQr } from "@/lib/customer-apps/loyalty-qr";
import {
  buildLoyaltyRulesPreview,
  calculateEarnPoints,
  calculateRedeem,
  estimateCurrencyValue,
  formatRedeemRatioLabel,
  normalizeLoyaltyPhone,
  phoneDigitCount,
} from "@/lib/customer-apps/loyalty-math";
import { isPublishedLive } from "@/lib/customer-apps/types";
import { getCurrencyConfig } from "@/lib/currency/runtime";
import type { ActionResult } from "@/types/commerce";

export type PosLoyaltyContext = {
  available: boolean;
  reason?: string;
  appId?: string;
  appSlug?: string;
  appStatus?: string;
  rules?: LoyaltyRules;
  rulesSummary?: string[];
  calcPreview?: string[];
};

export type PosLoyaltyLookup = {
  phone: string;
  balance: number;
  recent: { delta_points: number; reason: string; created_at: string }[];
  rules: LoyaltyRules;
  currencyValueEstimate: number;
};

function rulesSummary(rules: LoyaltyRules): string[] {
  const sym = getCurrencyConfig().symbol;
  const lines: string[] = [];
  if (rules.rules_note?.trim()) lines.push(rules.rules_note.trim());
  if (rules.welcome_bonus_points > 0) {
    lines.push(`Welcome bonus: ${rules.welcome_bonus_points} pts (new cards)`);
  }
  if (rules.points_per_completed_booking > 0) {
    lines.push(`Service on sale: +${rules.points_per_completed_booking} pts`);
  }
  if (rules.points_per_product_purchase > 0) {
    lines.push(`Product on sale: +${rules.points_per_product_purchase} pts`);
  }
  if (rules.points_per_currency > 0) {
    lines.push(`Spend: +${rules.points_per_currency} pt(s) per ${sym || "currency unit"}`);
  }
  lines.push(`Min redeem: ${rules.min_redeem_points} pts`);
  if (rules.redeem_points_per_currency > 0) {
    lines.push(
      `${formatRedeemRatioLabel(rules.redeem_points_per_currency, `${sym || "currency"} off`)} at checkout`
    );
  }
  return lines;
}

async function maybeAwardWelcomeBonus(input: {
  customerAppId: string;
  organizationId: string;
  phone: string;
  appCustomerId: string;
  rules: LoyaltyRules;
  isNewAppCustomer: boolean;
}) {
  if (!input.isNewAppCustomer || input.rules.welcome_bonus_points <= 0) return;
  await awardLoyaltyPoints({
    customerAppId: input.customerAppId,
    organizationId: input.organizationId,
    phone: input.phone,
    delta: Math.trunc(input.rules.welcome_bonus_points),
    reason: "Welcome bonus",
    idempotencyKey: `welcome:${input.appCustomerId}`,
    referenceType: "welcome",
    referenceId: input.appCustomerId,
  });
}

async function requirePosLoyaltyApp() {
  const canPos = await checkAction("pos.sell");
  if (!canPos) throw new Error("You do not have POS access.");
  const org = await requireOrganization();
  const app = await getCustomerAppByOrg(org.organizationId);
  if (!app) {
    return {
      org,
      app: null as null,
      error:
        "Customer app is not enabled for this store. Ask Super Admin to enable it.",
    };
  }
  if (!isPublishedLive(app.status)) {
    return {
      org,
      app,
      error: `Customer app is ${app.status}. Publish it from App → Customer App, then enable Points & rules.`,
    };
  }
  const rules = await getLoyaltyRules(app.id);
  if (!rules.enabled) {
    return {
      org,
      app,
      error:
        "Loyalty / Virtual Card is off. Enable Points & rules in the Customer App dashboard.",
    };
  }
  return { org, app, rules, error: null as string | null };
}

/** Whether Virtual Card should appear on POS for this store. */
export async function getPosLoyaltyContext(): Promise<PosLoyaltyContext> {
  try {
    const canPos = await checkAction("pos.sell");
    if (!canPos) return { available: false, reason: "No POS access" };

    const org = await requireOrganization();
    const app = await getCustomerAppByOrg(org.organizationId);
    if (!app) {
      return {
        available: false,
        reason: "Customer app not enabled for this store",
      };
    }
    // Draft / setup / approved / suspended / deactivated → never show Virtual Card on POS.
    if (!isPublishedLive(app.status)) {
      return {
        available: false,
        reason: `App is not published (${app.status}). Publish from Customer App to show Virtual Card on POS.`,
        appId: app.id,
        appSlug: app.slug,
        appStatus: app.status,
      };
    }
    const rules = await getLoyaltyRules(app.id);
    if (!rules.enabled) {
      return {
        available: false,
        reason: "Loyalty disabled — turn on Points & rules in Customer App",
        appId: app.id,
        appSlug: app.slug,
        appStatus: app.status,
        rules,
      };
    }
    return {
      available: true,
      appId: app.id,
      appSlug: app.slug,
      appStatus: app.status,
      rules,
      rulesSummary: rulesSummary(rules),
      calcPreview: buildLoyaltyRulesPreview(rules, 1000, getCurrencyConfig().symbol),
    };
  } catch (e) {
    return {
      available: false,
      reason: e instanceof Error ? e.message : "Unavailable",
    };
  }
}

/** Lookup loyalty balance for a CRM customer phone. */
export async function lookupPosLoyaltyByPhone(
  phone: string
): Promise<{ data?: PosLoyaltyLookup; error?: string }> {
  try {
    const ctx = await requirePosLoyaltyApp();
    if (ctx.error || !ctx.app || !ctx.rules) {
      return { error: ctx.error || "Unavailable" };
    }

    const digits = normalizeLoyaltyPhone(phone);
    if (phoneDigitCount(digits) < 10) {
      return {
        error: "Customer needs a phone number with at least 10 digits.",
      };
    }

    const bal = await getLoyaltyBalance(ctx.app.id, digits);
    return {
      data: {
        phone: digits,
        balance: bal.balance,
        recent: bal.recent,
        rules: ctx.rules,
        currencyValueEstimate: estimateCurrencyValue(
          bal.balance,
          ctx.rules.redeem_points_per_currency
        ),
      },
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Lookup failed" };
  }
}

/** Preview redeem (no ledger write) — used by POS UI for live discount estimate. */
export async function previewPosLoyaltyRedeem(input: {
  phone: string;
  points: number;
  maxDiscountCurrency?: number | null;
}): Promise<
  ActionResult & {
    pointsToRedeem?: number;
    discountAmount?: number;
    remainderPoints?: number;
    balance?: number;
  }
> {
  try {
    const ctx = await requirePosLoyaltyApp();
    if (ctx.error || !ctx.app || !ctx.rules) {
      return { error: ctx.error || "Unavailable" };
    }
    const phone = normalizeLoyaltyPhone(input.phone);
    const bal = await getLoyaltyBalance(ctx.app.id, phone);
    const calc = calculateRedeem(ctx.rules, {
      requestedPoints: input.points,
      balance: bal.balance,
      maxDiscountCurrency: input.maxDiscountCurrency,
    });
    if (calc.error) return { error: calc.error, balance: bal.balance };
    return {
      success: true,
      pointsToRedeem: calc.pointsToRedeem,
      discountAmount: calc.discountAmount,
      remainderPoints: calc.remainderPoints,
      balance: bal.balance,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Preview failed" };
  }
}

/** Receptionist grants (+) or adjusts points for a phone. */
export async function adjustPosLoyaltyPoints(input: {
  phone: string;
  delta: number;
  reason?: string;
  salonCustomerId?: string | null;
}): Promise<ActionResult & { balance?: number }> {
  try {
    const ctx = await requirePosLoyaltyApp();
    if (ctx.error || !ctx.app || !ctx.rules) {
      return { error: ctx.error || "Unavailable" };
    }

    const phone = normalizeLoyaltyPhone(input.phone);
    if (phoneDigitCount(phone) < 10) {
      return { error: "Valid phone is required." };
    }
    const delta = Math.trunc(Number(input.delta));
    if (!Number.isFinite(delta) || delta === 0) {
      return { error: "Enter a non-zero points amount." };
    }

    const { upsertAppCustomer, ensureDefaultPointType, awardTypedPoints } =
      await import("@/lib/customer-apps/domain");
    const { caAdmin } = await import("@/lib/customer-apps/admin");
    const admin = caAdmin();
    const { data: existingRow } = await admin
      .from("customer_app_customers")
      .select("id")
      .eq("customer_app_id", ctx.app.id)
      .eq("phone", phone)
      .maybeSingle();

    const appCustomer = await upsertAppCustomer({
      customerAppId: ctx.app.id,
      organizationId: ctx.org.organizationId,
      firstName: "POS",
      phone,
      salonCustomerId: input.salonCustomerId ?? null,
    });

    await maybeAwardWelcomeBonus({
      customerAppId: ctx.app.id,
      organizationId: ctx.org.organizationId,
      phone,
      appCustomerId: appCustomer.id,
      rules: ctx.rules,
      isNewAppCustomer: !existingRow,
    });

    const type = await ensureDefaultPointType(ctx.app.id);
    const result = await awardTypedPoints({
      customerAppId: ctx.app.id,
      organizationId: ctx.org.organizationId,
      phone,
      pointTypeId: type.id,
      delta,
      reason:
        input.reason?.trim() ||
        (delta > 0 ? "POS points add" : "POS points adjust"),
      idempotencyKey: `pos_adj:${ctx.app.id}:${phone}:${delta}:${Date.now()}`,
      appCustomerId: appCustomer.id,
    });

    const { notifyCustomerPointsPush } = await import("@/lib/customer-apps/push");
    notifyCustomerPointsPush({
      customerAppId: ctx.app.id,
      appCustomerId: appCustomer.id,
      title: delta > 0 ? "Points added" : "Points updated",
      body:
        delta > 0
          ? `+${delta} points added at the salon. Balance: ${result.balance ?? "—"}`
          : `${delta} points adjusted at the salon. Balance: ${result.balance ?? "—"}`,
    });

    return { success: true, balance: result.balance };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Adjust failed" };
  }
}

/**
 * Redeem points at desk for selected customer.
 * Uses shared math: snaps to convertible units, caps to cart, never burns remainder.
 */
export async function redeemPosLoyaltyByPhone(input: {
  phone: string;
  points: number;
  reason?: string;
  salonCustomerId?: string | null;
  maxDiscountCurrency?: number | null;
}): Promise<
  ActionResult & {
    balance?: number;
    redeemed?: number;
    discountAmount?: number;
    remainderPoints?: number;
  }
> {
  try {
    const ctx = await requirePosLoyaltyApp();
    if (ctx.error || !ctx.app || !ctx.rules) {
      return { error: ctx.error || "Unavailable" };
    }

    const phone = normalizeLoyaltyPhone(input.phone);
    if (phoneDigitCount(phone) < 10) {
      return { error: "Valid phone is required." };
    }

    const current = await getLoyaltyBalance(ctx.app.id, phone);
    const calc = calculateRedeem(ctx.rules, {
      requestedPoints: input.points,
      balance: current.balance,
      maxDiscountCurrency: input.maxDiscountCurrency,
    });
    if (calc.error || calc.pointsToRedeem < 1 || calc.discountAmount < 1) {
      return { error: calc.error || "Nothing to redeem." };
    }

    const { upsertAppCustomer } = await import("@/lib/customer-apps/domain");
    // Link CRM customer if needed — never award welcome mid-redeem (balance must match calc).
    const appCustomer = await upsertAppCustomer({
      customerAppId: ctx.app.id,
      organizationId: ctx.org.organizationId,
      firstName: "POS",
      phone,
      salonCustomerId: input.salonCustomerId ?? null,
    });

    const result = await awardLoyaltyPoints({
      customerAppId: ctx.app.id,
      organizationId: ctx.org.organizationId,
      phone,
      delta: -calc.pointsToRedeem,
      reason:
        input.reason?.trim() ||
        `POS redeem (${calc.pointsToRedeem} pts → ${calc.discountAmount} off)`,
      idempotencyKey: `pos_redeem:${ctx.app.id}:${phone}:${calc.pointsToRedeem}:${calc.discountAmount}:${Date.now()}`,
      referenceType: "pos_redeem",
      customerId: input.salonCustomerId ?? null,
    });

    const { notifyCustomerPointsPush } = await import("@/lib/customer-apps/push");
    notifyCustomerPointsPush({
      customerAppId: ctx.app.id,
      appCustomerId: appCustomer.id,
      title: "Points redeemed",
      body: `-${calc.pointsToRedeem} pts for ${calc.discountAmount} off. Balance: ${result.balance ?? "—"}`,
    });

    return {
      success: true,
      balance: result.balance,
      redeemed: calc.pointsToRedeem,
      discountAmount: calc.discountAmount,
      remainderPoints: calc.remainderPoints,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Redeem failed" };
  }
}

/** Preview QR redeem without writing to the ledger (stage on POS until Complete sale). */
export async function previewPosLoyaltyQr(input: {
  token: string;
  points: number;
  maxDiscountCurrency?: number | null;
}): Promise<
  ActionResult & {
    pointsToRedeem?: number;
    discountAmount?: number;
    remainderPoints?: number;
    balance?: number;
    phone?: string;
  }
> {
  try {
    const ctx = await requirePosLoyaltyApp();
    if (ctx.error || !ctx.app || !ctx.rules) {
      return { error: ctx.error || "Unavailable" };
    }
    const { verifyLoyaltyQrToken } = await import("@/lib/customer-apps/loyalty-qr");
    const { getCustomerAppOrganizationIds } = await import(
      "@/lib/customer-apps/service"
    );
    const organizationIds = await getCustomerAppOrganizationIds(ctx.app.id);
    if (!organizationIds.includes(ctx.org.organizationId)) {
      return { error: "This store is not linked to the customer app." };
    }
    const verified = verifyLoyaltyQrToken(input.token.trim());
    if (!verified.ok) return { error: verified.error };
    if (verified.claims.appId !== ctx.app.id) {
      return { error: "QR belongs to a different customer app." };
    }
    if (!organizationIds.includes(verified.claims.orgId)) {
      return { error: "QR salon is not assigned to this customer app." };
    }
    const phone = normalizeLoyaltyPhone(verified.claims.phone);
    const bal = await getLoyaltyBalance(ctx.app.id, phone);
    const calc = calculateRedeem(ctx.rules, {
      requestedPoints: input.points,
      balance: bal.balance,
      maxDiscountCurrency: input.maxDiscountCurrency,
    });
    if (calc.error) return { error: calc.error, balance: bal.balance, phone };
    return {
      success: true,
      pointsToRedeem: calc.pointsToRedeem,
      discountAmount: calc.discountAmount,
      remainderPoints: calc.remainderPoints,
      balance: bal.balance,
      phone,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "QR preview failed" };
  }
}

/** Redeem via customer's mobile Virtual Card QR token. */
export async function redeemPosLoyaltyQr(input: {
  token: string;
  points: number;
  reason?: string;
  maxDiscountCurrency?: number | null;
}): Promise<
  ActionResult & {
    balance?: number;
    redeemed?: number;
    discountAmount?: number;
    remainderPoints?: number;
    phone?: string;
  }
> {
  try {
    const ctx = await requirePosLoyaltyApp();
    if (ctx.error || !ctx.app || !ctx.rules) {
      return { error: ctx.error || "Unavailable" };
    }

    // Accept QR stamped for owner or any assigned salon of this app (multi-location).
    const { getCustomerAppOrganizationIds } = await import(
      "@/lib/customer-apps/service"
    );
    const organizationIds = await getCustomerAppOrganizationIds(ctx.app.id);
    if (!organizationIds.includes(ctx.org.organizationId)) {
      return { error: "This store is not linked to the customer app." };
    }

    const result = await redeemLoyaltyQr({
      customerAppId: ctx.app.id,
      organizationIds,
      token: input.token.trim(),
      points: input.points,
      reason: input.reason,
      maxDiscountCurrency: input.maxDiscountCurrency,
    });

    return {
      success: true,
      balance: result.balance,
      redeemed: result.redeemed,
      discountAmount: result.discountAmount,
      remainderPoints: result.remainderPoints,
      phone: result.phone,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "QR redeem failed" };
  }
}

/**
 * After a completed POS sale — award points from business rules.
 * Safe to call with idempotency on saleId.
 */
export async function awardPosLoyaltyForSale(input: {
  saleId: string;
  phone: string;
  saleTotal: number;
  hasService: boolean;
  hasProduct: boolean;
  /** Cart service lines with optional per-service loyalty_points. */
  serviceLines?: { loyaltyPoints?: number | null; quantity?: number }[];
  salonCustomerId?: string | null;
}): Promise<ActionResult & { awardedPoints?: number; balance?: number }> {
  try {
    const ctx = await requirePosLoyaltyApp();
    if (ctx.error || !ctx.app || !ctx.rules) {
      return { success: true, awardedPoints: 0 }; // soft-skip if loyalty off
    }

    const phone = normalizeLoyaltyPhone(input.phone);
    if (phoneDigitCount(phone) < 10) {
      return { success: true, awardedPoints: 0 };
    }

    const earn = calculateEarnPoints(ctx.rules, {
      netSpend: input.saleTotal,
      hasService: input.hasService,
      hasProduct: input.hasProduct,
      serviceLines: input.serviceLines,
    });
    if (earn.total <= 0) return { success: true, awardedPoints: 0 };

    const { upsertAppCustomer, ensureDefaultPointType, awardTypedPoints } =
      await import("@/lib/customer-apps/domain");
    const { caAdmin } = await import("@/lib/customer-apps/admin");
    const admin = caAdmin();
    const { data: existingRow } = await admin
      .from("customer_app_customers")
      .select("id")
      .eq("customer_app_id", ctx.app.id)
      .eq("phone", phone)
      .maybeSingle();

    const appCustomer = await upsertAppCustomer({
      customerAppId: ctx.app.id,
      organizationId: ctx.org.organizationId,
      firstName: "POS",
      phone,
      salonCustomerId: input.salonCustomerId ?? null,
    });

    await maybeAwardWelcomeBonus({
      customerAppId: ctx.app.id,
      organizationId: ctx.org.organizationId,
      phone,
      appCustomerId: appCustomer.id,
      rules: ctx.rules,
      isNewAppCustomer: !existingRow,
    });

    const type = await ensureDefaultPointType(ctx.app.id);
    const reasonParts = [
      earn.spendPoints > 0 ? `spend ${earn.spendPoints}` : null,
      earn.servicePoints > 0 ? `services ${earn.servicePoints}` : null,
      earn.bookingBonus > 0 ? `service ${earn.bookingBonus}` : null,
      earn.productBonus > 0 ? `product ${earn.productBonus}` : null,
    ].filter(Boolean);

    const result = await awardTypedPoints({
      customerAppId: ctx.app.id,
      organizationId: ctx.org.organizationId,
      phone,
      pointTypeId: type.id,
      delta: earn.total,
      reason: `Sale earn (${input.saleId.slice(0, 8)}): ${reasonParts.join(" + ")}`,
      idempotencyKey: `sale_earn:${input.saleId}`,
      appCustomerId: appCustomer.id,
    });

    if (result.awarded && earn.total > 0) {
      const { notifyCustomerPointsPush } = await import("@/lib/customer-apps/push");
      notifyCustomerPointsPush({
        customerAppId: ctx.app.id,
        appCustomerId: appCustomer.id,
        title: "You earned points",
        body: `+${earn.total} pts from your visit. Balance: ${result.balance ?? "—"}`,
      });
    }

    return {
      success: true,
      awardedPoints: result.awarded ? earn.total : 0,
      balance: result.balance,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Earn failed" };
  }
}

/**
 * After POS checkout — create a blocking in-app review prompt + push the customer.
 * Soft-skips when the customer app is unpublished or there are no reviewable lines.
 * Does not require loyalty to be enabled.
 */
export async function promptPosSaleReview(input: {
  saleId: string;
  phone: string;
  salonCustomerId?: string | null;
  items: {
    itemType: "SERVICE" | "PRODUCT";
    itemId: string;
    name: string;
  }[];
}): Promise<ActionResult & { promptId?: string }> {
  try {
    const canPos = await checkAction("pos.sell");
    if (!canPos) return { success: true };
    const org = await requireOrganization();
    const app = await getCustomerAppByOrg(org.organizationId);
    if (!app || !isPublishedLive(app.status)) return { success: true };

    const phone = normalizeLoyaltyPhone(input.phone);
    if (phoneDigitCount(phone) < 10) return { success: true };

    const reviewItems = input.items
      .filter((i) => i.itemId && i.name)
      .map((i) => ({
        targetType:
          i.itemType === "SERVICE"
            ? ("service" as const)
            : ("pos_product" as const),
        targetId: i.itemId,
        targetName: i.name.trim() || "Item",
      }));
    if (!reviewItems.length) return { success: true };

    const { upsertAppCustomer } = await import("@/lib/customer-apps/domain");
    const appCustomer = await upsertAppCustomer({
      customerAppId: app.id,
      organizationId: org.organizationId,
      firstName: "POS",
      phone,
      salonCustomerId: input.salonCustomerId ?? null,
    });

    const { createSaleReviewPrompt } = await import(
      "@/lib/customer-apps/review-prompts"
    );
    const prompt = await createSaleReviewPrompt({
      customerAppId: app.id,
      organizationId: org.organizationId,
      appCustomerId: appCustomer.id,
      crmCustomerId: input.salonCustomerId ?? null,
      saleId: input.saleId,
      items: reviewItems,
    });

    if (prompt) {
      const { sendExpoPushToCustomer } = await import("@/lib/customer-apps/push");
      void sendExpoPushToCustomer({
        customerAppId: app.id,
        appCustomerId: appCustomer.id,
        title: "How was your visit?",
        body: "Please rate your visit — it only takes a moment.",
        data: { kind: "review_prompt", promptId: prompt.id, screen: "home" },
      });
    }

    return { success: true, promptId: prompt?.id };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Review prompt failed" };
  }
}
