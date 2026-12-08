import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeDiscount, isExhausted, normalizeCode } from "../../src/modules/platform-billing/offer-calc.js";

describe("computeDiscount", () => {
  it("percent, once: whole invoice discounted", () => {
    assert.deepEqual(computeDiscount({ type: "PERCENT", value: 20, duration: "ONCE", durationMonths: null }, 12000, 12, 0), { discount: 2400, discountMonths: 12 });
  });
  it("once: nothing after first use", () => {
    assert.equal(computeDiscount({ type: "PERCENT", value: 20, duration: "ONCE", durationMonths: null }, 1000, 1, 1).discount, 0);
  });
  it("percent, first N months: only remaining months", () => {
    const terms = { type: "PERCENT", value: 50, duration: "MONTHS", durationMonths: 3 } as const;
    assert.deepEqual(computeDiscount(terms, 12000, 12, 0), { discount: 1500, discountMonths: 3 });
    assert.deepEqual(computeDiscount(terms, 1000, 1, 2), { discount: 500, discountMonths: 1 });
    assert.equal(computeDiscount(terms, 1000, 1, 3).discount, 0);
  });
  it("fixed once is a flat amount; fixed per month multiplies", () => {
    assert.equal(computeDiscount({ type: "FIXED", value: 500, duration: "ONCE", durationMonths: null }, 6000, 6, 0).discount, 500);
    assert.equal(computeDiscount({ type: "FIXED", value: 100, duration: "FOREVER", durationMonths: null }, 6000, 6, 0).discount, 600);
  });
  it("discount never exceeds the subtotal", () => {
    assert.equal(computeDiscount({ type: "FIXED", value: 9999, duration: "ONCE", durationMonths: null }, 1000, 1, 0).discount, 1000);
    assert.equal(computeDiscount({ type: "PERCENT", value: 100, duration: "FOREVER", durationMonths: null }, 1000, 1, 0).discount, 1000);
  });
  it("rounds to 2 decimals and ignores empty invoices", () => {
    assert.equal(computeDiscount({ type: "PERCENT", value: 33.33, duration: "ONCE", durationMonths: null }, 100, 1, 0).discount, 33.33);
    assert.equal(computeDiscount({ type: "PERCENT", value: 10, duration: "ONCE", durationMonths: null }, 0, 1, 0).discount, 0);
  });
});

describe("offer helpers", () => {
  it("isExhausted", () => {
    assert.equal(isExhausted({ duration: "ONCE", durationMonths: null }, 1), true);
    assert.equal(isExhausted({ duration: "MONTHS", durationMonths: 3 }, 2), false);
    assert.equal(isExhausted({ duration: "MONTHS", durationMonths: 3 }, 3), true);
    assert.equal(isExhausted({ duration: "FOREVER", durationMonths: null }, 99), false);
  });
  it("normalizeCode", () => assert.equal(normalizeCode(" eid 30 "), "EID30"));
});
