import type { LoyaltyRules } from "@/lib/customer-apps/engagement";

/** Strip phone to digits / leading + for loyalty identity. */
export function normalizeLoyaltyPhone(phone: string): string {
  return phone.replace(/[^\d+]/g, "").trim();
}

export function phoneDigitCount(phone: string): number {
  return normalizeLoyaltyPhone(phone).replace(/\D/g, "").length;
}

/** POS Virtual Card UI — only when Customer App is published and loyalty is on. */
export function isPosVirtualCardEnabled<
  T extends { available?: boolean; appStatus?: string },
>(ctx: T | null | undefined): ctx is T & { available: true } {
  if (!ctx?.available) return false;
  // Draft / setup / approved / suspended never show on POS.
  return ctx.appStatus === "published";
}

export type EarnBreakdown = {
  spendPoints: number;
  bookingBonus: number;
  productBonus: number;
  /** Sum of custom per-service points (when services set loyalty_points). */
  servicePoints: number;
  total: number;
};

export type EarnServiceLine = {
  /** Custom points on the service; null/undefined = use generic booking bonus. */
  loyaltyPoints?: number | null;
  quantity?: number;
};

/**
 * Points earned from a completed sale using admin loyalty rules + optional per-service overrides.
 * Spend points: floor(netSpend × points_per_currency).
 * Service bonus:
 *   - If any sold service has custom `loyalty_points`, sum (points × qty) for those lines.
 *     Services without custom points still contribute the generic booking bonus once (if any
 *     such line exists, or when only hasService is known).
 *   - If no custom service points and hasService, use flat points_per_completed_booking once.
 * Product bonus: flat once when hasProduct.
 */
export function calculateEarnPoints(
  rules: Pick<
    LoyaltyRules,
    | "points_per_currency"
    | "points_per_completed_booking"
    | "points_per_product_purchase"
  >,
  input: {
    /** Invoice total after discount — amount the sale is for. */
    netSpend: number;
    hasService: boolean;
    hasProduct: boolean;
    /** Optional cart service lines with per-service loyalty overrides. */
    serviceLines?: EarnServiceLine[];
  }
): EarnBreakdown {
  const net = Math.max(0, Number(input.netSpend) || 0);
  const rate = Math.max(0, Number(rules.points_per_currency) || 0);
  const spendPoints = rate > 0 && net > 0 ? Math.floor(net * rate) : 0;

  const lines = input.serviceLines ?? [];
  let servicePoints = 0;
  let hasCustomService = false;
  let hasBaseServiceLine = false;

  for (const line of lines) {
    const qty = Math.max(1, Math.trunc(Number(line.quantity) || 1));
    if (line.loyaltyPoints != null && Number.isFinite(Number(line.loyaltyPoints))) {
      hasCustomService = true;
      servicePoints += Math.max(0, Math.trunc(Number(line.loyaltyPoints))) * qty;
    } else {
      hasBaseServiceLine = true;
    }
  }

  const useGenericBooking =
    input.hasService &&
    rules.points_per_completed_booking > 0 &&
    (lines.length === 0 || hasBaseServiceLine || (!hasCustomService && lines.length > 0));

  const bookingBonus = useGenericBooking
    ? Math.trunc(rules.points_per_completed_booking)
    : 0;

  const productBonus =
    input.hasProduct && rules.points_per_product_purchase > 0
      ? Math.trunc(rules.points_per_product_purchase)
      : 0;

  return {
    spendPoints,
    bookingBonus,
    productBonus,
    servicePoints,
    total: spendPoints + bookingBonus + productBonus + servicePoints,
  };
}

export type RedeemBreakdown = {
  /** Points actually deducted (aligned to whole currency units). */
  pointsToRedeem: number;
  /** Currency discount to apply at checkout. */
  discountAmount: number;
  /** Requested points kept on the card (not deducted). */
  remainderPoints: number;
  error?: string;
};

function pointsRequiredForDiscount(discountAmount: number, rate: number): number {
  if (discountAmount <= 0 || rate <= 0) return 0;
  // Integer ledger: charge ceil(currency × rate) so we never under-charge.
  return Math.ceil(discountAmount * rate - 1e-9);
}

/**
 * Redeem calculation:
 * - Enforces min redeem
 * - Never exceeds balance
 * - Caps discount to remaining cart value when provided
 * - Snaps down to whole currency units so leftover points are NOT burned
 *   e.g. rate 100, request 150 → redeem 100 pts → 1 currency (50 kept)
 */
export function calculateRedeem(
  rules: Pick<LoyaltyRules, "redeem_points_per_currency" | "min_redeem_points">,
  input: {
    requestedPoints: number;
    balance: number;
    /** Max currency discount still allowed (subtotal − current discount). */
    maxDiscountCurrency?: number | null;
  }
): RedeemBreakdown {
  const requested = Math.floor(Number(input.requestedPoints) || 0);
  const balance = Math.max(0, Math.floor(Number(input.balance) || 0));
  const rate = Number(rules.redeem_points_per_currency) || 0;
  const minRedeem = Math.max(0, Math.trunc(rules.min_redeem_points) || 0);

  if (!Number.isFinite(requested) || requested < 1) {
    return {
      pointsToRedeem: 0,
      discountAmount: 0,
      remainderPoints: 0,
      error: "Enter points to redeem (at least 1).",
    };
  }
  if (rate <= 0) {
    return {
      pointsToRedeem: 0,
      discountAmount: 0,
      remainderPoints: 0,
      error:
        "Redeem rate is not configured. Set “Redeem points ≈ 1 currency” in App → Points & rules.",
    };
  }
  if (requested < minRedeem) {
    return {
      pointsToRedeem: 0,
      discountAmount: 0,
      remainderPoints: 0,
      error: `Minimum redeem is ${minRedeem} points.`,
    };
  }
  if (balance < minRedeem) {
    return {
      pointsToRedeem: 0,
      discountAmount: 0,
      remainderPoints: 0,
      error: `Balance ${balance} is below the minimum redeem of ${minRedeem}.`,
    };
  }
  if (balance < requested) {
    return {
      pointsToRedeem: 0,
      discountAmount: 0,
      remainderPoints: 0,
      error: `Insufficient points (balance ${balance}).`,
    };
  }

  let maxPoints = Math.min(requested, balance);
  let maxCurrencyCap = Number.POSITIVE_INFINITY;

  if (
    input.maxDiscountCurrency != null &&
    Number.isFinite(input.maxDiscountCurrency)
  ) {
    maxCurrencyCap = Math.max(0, Number(input.maxDiscountCurrency));
    if (maxCurrencyCap <= 0) {
      return {
        pointsToRedeem: 0,
        discountAmount: 0,
        remainderPoints: 0,
        error: "Cart is already fully discounted — nothing left to redeem against.",
      };
    }
  }

  let discountAmount = Math.min(
    Math.floor(maxPoints / rate),
    Number.isFinite(maxCurrencyCap) ? Math.floor(maxCurrencyCap) : Number.MAX_SAFE_INTEGER
  );

  while (discountAmount >= 1) {
    const pointsToRedeem = pointsRequiredForDiscount(discountAmount, rate);
    if (
      pointsToRedeem >= minRedeem &&
      pointsToRedeem <= maxPoints &&
      pointsToRedeem <= balance
    ) {
      return {
        pointsToRedeem,
        discountAmount,
        remainderPoints: Math.max(0, requested - pointsToRedeem),
      };
    }
    discountAmount -= 1;
  }

  return {
    pointsToRedeem: 0,
    discountAmount: 0,
    remainderPoints: requested,
    error:
      rate > 1
        ? `Need at least ${Math.max(minRedeem, Math.ceil(rate))} convertible points for 1 currency unit off.`
        : "Not enough convertible points for a discount.",
  };
}

/** Approximate currency value of a points balance. */
export function estimateCurrencyValue(
  balance: number,
  redeemPointsPerCurrency: number
): number {
  const rate = Number(redeemPointsPerCurrency) || 0;
  if (rate <= 0) return 0;
  return Math.floor(Math.max(0, balance) / rate);
}

/** Admin editor pair: "X points = Y currency off". */
export type RedeemRatioPair = {
  points: number;
  currencyOff: number;
};

/** Stored rate = points required for 1 currency unit off. */
export function redeemRateFromPair(points: number, currencyOff: number): number {
  const p = Math.max(0.01, Number(points) || 0);
  const c = Math.max(0.01, Number(currencyOff) || 0);
  return Math.round((p / c) * 10000) / 10000;
}

/** Friendly "X pts = Y off" pair from stored redeem_points_per_currency. */
export function redeemPairFromRate(rate: number): RedeemRatioPair {
  const r = Math.max(0.0001, Number(rate) || 1);
  // 1 pt = 1 currency → show 100 pts = 100 off (PKR-style parity)
  if (Math.abs(r - 1) < 1e-6) return { points: 100, currencyOff: 100 };
  // Classic: 100 pts = 1 off (USD-style)
  if (Math.abs(r - 100) < 1e-6) return { points: 100, currencyOff: 1 };
  if (Math.abs(r - 50) < 1e-6) return { points: 50, currencyOff: 1 };
  if (Math.abs(r - Math.round(r)) < 1e-6) {
    return { points: Math.round(r), currencyOff: 1 };
  }
  const currencyOff = Math.round((100 / r) * 100) / 100;
  return { points: 100, currencyOff: Math.max(0.01, currencyOff) };
}

export function formatRedeemRatioLabel(
  rate: number,
  currencyLabel = "off"
): string {
  const pair = redeemPairFromRate(rate);
  return `${pair.points} pts = ${pair.currencyOff} ${currencyLabel}`.trim();
}

/** Admin / POS human-readable example from current rules. */
export function buildLoyaltyRulesPreview(
  rules: LoyaltyRules,
  sampleSpend = 1000,
  currencySymbol = ""
): string[] {
  const sym = currencySymbol.trim();
  const unit = sym || "currency";
  const earn = calculateEarnPoints(rules, {
    netSpend: sampleSpend,
    hasService: true,
    hasProduct: true,
  });
  const lines: string[] = [];
  lines.push(
    `Example sale ${sym ? `${sym} ${sampleSpend}` : String(sampleSpend)}: +${earn.total} pts` +
      ` (spend ${earn.spendPoints}` +
      (earn.bookingBonus ? ` + booking ${earn.bookingBonus}` : "") +
      (earn.productBonus ? ` + product ${earn.productBonus}` : "") +
      ")"
  );
  if (rules.welcome_bonus_points > 0) {
    lines.push(`New card welcome: +${rules.welcome_bonus_points} pts (once)`);
  }
  if (rules.redeem_points_per_currency > 0) {
    lines.push(
      `${formatRedeemRatioLabel(rules.redeem_points_per_currency, `${unit} off`)}` +
        ` (min ${rules.min_redeem_points} pts)`
    );
  }
  const redeemSample = Math.max(
    rules.min_redeem_points,
    Math.ceil(rules.redeem_points_per_currency || 1)
  );
  const redeem = calculateRedeem(rules, {
    requestedPoints: redeemSample,
    balance: Math.max(redeemSample, 10_000),
  });
  if (redeem.discountAmount > 0) {
    lines.push(
      `Redeem ${redeem.pointsToRedeem} pts → ${sym ? `${sym} ` : ""}${redeem.discountAmount} off`
    );
  }
  return lines;
}
