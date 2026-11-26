/**
 * PIN crypto tests.
 * Run: npx tsx --test lib/customer-apps/pin-crypto.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hashPin,
  validatePinExact6,
  verifyPin,
} from "./pin-crypto";

describe("pin-crypto", () => {
  it("rejects non-6-digit PINs", () => {
    assert.ok(validatePinExact6("1234"));
    assert.equal(validatePinExact6("123456"), null);
    assert.ok(validatePinExact6("abcdef"));
  });

  it("hashes and verifies PIN without storing plaintext", async () => {
    const hash = await hashPin("482910");
    assert.ok(hash.startsWith("scrypt$"));
    assert.equal(hash.includes("482910"), false);
    assert.equal(await verifyPin("482910", hash), true);
    assert.equal(await verifyPin("000000", hash), false);
  });
});
