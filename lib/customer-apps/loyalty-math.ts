import type { LoyaltyRules } from "@/lib/customer-apps/engagement";

/** Strip phone to digits / leading + for loyalty identity. */
export function normalizeLoyaltyPhone(phone: string): string {
  return phone.replace(/[^\d+]/g, "").trim();
}

export function phoneDigitCount(phone: string): number {
  return normalizeLoyaltyPhone(phone).replace(/\D/g, "").length;
}

export type EarnBreakdown = {
  spendPoints: number;
  bookingBonus: number;
  productBonus: number;
  total: number;
};

/**
 * Points earned from a completed sale using admin loyalty rules.
 * Spend points: floor(netSpend × points_per_currency).
 * Booking / product bonuses: flat once per sale when those item kinds exist.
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
  }
): EarnBreakdown {
  const net = Math.max(0, Number(input.netSpend) || 0);
  const rate = Math.max(0, Number(rules.points_per_currency) || 0);
  const spendPoints = rate > 0 && net > 0 ? Math.floor(net * rate) : 0;
  const bookingBonus =
    input.hasService && rules.points_per_completed_booking > 0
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
    total: spendPoints + bookingBonus + productBonus,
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

/** Admin / POS human-readable example from current rules. */
export function buildLoyaltyRulesPreview(
  rules: LoyaltyRules,
  sampleSpend = 1000
): string[] {
  const earn = calculateEarnPoints(rules, {
    netSpend: sampleSpend,
    hasService: true,
    hasProduct: true,
  });
  const lines: string[] = [];
  lines.push(
    `Example sale ${sampleSpend}: +${earn.total} pts` +
      ` (spend ${earn.spendPoints}` +
      (earn.bookingBonus ? ` + booking ${earn.bookingBonus}` : "") +
      (earn.productBonus ? ` + product ${earn.productBonus}` : "") +
      ")"
  );
  if (rules.welcome_bonus_points > 0) {
    lines.push(`New card welcome: +${rules.welcome_bonus_points} pts (once)`);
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
      `Redeem ${redeem.pointsToRedeem} pts → ${redeem.discountAmount} currency off`
    );
  } else if (rules.redeem_points_per_currency > 0) {
    lines.push(
      `${rules.redeem_points_per_currency} pts ≈ 1 currency unit off (min ${rules.min_redeem_points})`
    );
  }
  return lines;
}
