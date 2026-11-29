/**
 * Loyalty earn/redeem math — POS, QR, and admin rules share this module.
 * Run: npx tsx --test lib/customer-apps/loyalty-math.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateEarnPoints,
  calculateRedeem,
  estimateCurrencyValue,
  redeemPairFromRate,
  redeemRateFromPair,
} from "./loyalty-math";

const baseRules = {
  points_per_currency: 1,
  points_per_completed_booking: 10,
  points_per_product_purchase: 5,
  redeem_points_per_currency: 100,
  min_redeem_points: 100,
};

describe("calculateEarnPoints", () => {
  it("earns spend + service + product bonuses (POS sale preview)", () => {
    const earn = calculateEarnPoints(baseRules, {
      netSpend: 2000,
      hasService: true,
      hasProduct: false,
    });
    assert.equal(earn.spendPoints, 2000);
    assert.equal(earn.bookingBonus, 10);
    assert.equal(earn.productBonus, 0);
    assert.equal(earn.total, 2010);
  });

  it("uses net spend after discount (redeem reduces earn)", () => {
    const earn = calculateEarnPoints(baseRules, {
      netSpend: 1900,
      hasService: true,
      hasProduct: false,
    });
    assert.equal(earn.total, 1910);
  });

  it("respects double earn rate", () => {
    const earn = calculateEarnPoints(
      { ...baseRules, points_per_currency: 2 },
      { netSpend: 1000, hasService: false, hasProduct: true }
    );
    assert.equal(earn.spendPoints, 2000);
    assert.equal(earn.productBonus, 5);
    assert.equal(earn.servicePoints, 0);
    assert.equal(earn.total, 2005);
  });

  it("sums custom per-service points and skips base booking bonus", () => {
    const earn = calculateEarnPoints(baseRules, {
      netSpend: 1000,
      hasService: true,
      hasProduct: false,
      serviceLines: [
        { loyaltyPoints: 50, quantity: 1 },
        { loyaltyPoints: 25, quantity: 2 },
      ],
    });
    assert.equal(earn.servicePoints, 100);
    assert.equal(earn.bookingBonus, 0);
    assert.equal(earn.total, 1100);
  });

  it("keeps base booking bonus for services without custom points", () => {
    const earn = calculateEarnPoints(baseRules, {
      netSpend: 500,
      hasService: true,
      hasProduct: false,
      serviceLines: [
        { loyaltyPoints: 40, quantity: 1 },
        { loyaltyPoints: null, quantity: 1 },
      ],
    });
    assert.equal(earn.servicePoints, 40);
    assert.equal(earn.bookingBonus, 10);
    assert.equal(earn.total, 550);
  });
});

describe("calculateRedeem — admin rules", () => {
  it("100 pts = 1 currency off (default / dollar-style)", () => {
    const calc = calculateRedeem(
      { redeem_points_per_currency: 100, min_redeem_points: 100 },
      { requestedPoints: 100, balance: 500 }
    );
    assert.equal(calc.error, undefined);
    assert.equal(calc.discountAmount, 1);
    assert.equal(calc.pointsToRedeem, 100);
    assert.equal(calc.remainderPoints, 0);
  });

  it("100 pts = 100 currency off (rupee parity / rate 1)", () => {
    const calc = calculateRedeem(
      { redeem_points_per_currency: 1, min_redeem_points: 100 },
      { requestedPoints: 100, balance: 500 }
    );
    assert.equal(calc.error, undefined);
    assert.equal(calc.discountAmount, 100);
    assert.equal(calc.pointsToRedeem, 100);
  });

  it("keeps remainder when points are not divisible by rate", () => {
    const calc = calculateRedeem(
      { redeem_points_per_currency: 100, min_redeem_points: 100 },
      { requestedPoints: 250, balance: 250 }
    );
    assert.equal(calc.discountAmount, 2);
    assert.equal(calc.pointsToRedeem, 200);
    assert.equal(calc.remainderPoints, 50);
  });

  it("caps discount to remaining cart value", () => {
    const calc = calculateRedeem(
      { redeem_points_per_currency: 1, min_redeem_points: 100 },
      { requestedPoints: 500, balance: 500, maxDiscountCurrency: 150 }
    );
    assert.equal(calc.discountAmount, 150);
    assert.equal(calc.pointsToRedeem, 150);
    assert.equal(calc.remainderPoints, 350);
  });

  it("blocks redeem when balance is below minimum", () => {
    const calc = calculateRedeem(
      { redeem_points_per_currency: 1, min_redeem_points: 100 },
      { requestedPoints: 100, balance: 0 }
    );
    assert.ok(calc.error);
    assert.equal(calc.discountAmount, 0);
    assert.match(String(calc.error), /below the minimum/i);
  });

  it("blocks redeem when cart is already fully discounted", () => {
    const calc = calculateRedeem(
      { redeem_points_per_currency: 1, min_redeem_points: 100 },
      { requestedPoints: 100, balance: 500, maxDiscountCurrency: 0 }
    );
    assert.ok(calc.error);
    assert.equal(calc.discountAmount, 0);
  });
});

describe("redeemRateFromPair / redeemPairFromRate", () => {
  it("maps 100 pts = 100 off → rate 1", () => {
    assert.equal(redeemRateFromPair(100, 100), 1);
    assert.deepEqual(redeemPairFromRate(1), { points: 100, currencyOff: 100 });
  });

  it("maps 100 pts = 1 off → rate 100", () => {
    assert.equal(redeemRateFromPair(100, 1), 100);
    assert.deepEqual(redeemPairFromRate(100), { points: 100, currencyOff: 1 });
  });
});

describe("estimateCurrencyValue", () => {
  it("estimates redeemable value from balance", () => {
    assert.equal(estimateCurrencyValue(1000, 100), 10);
    assert.equal(estimateCurrencyValue(1000, 1), 1000);
    assert.equal(estimateCurrencyValue(50, 100), 0);
  });
});
