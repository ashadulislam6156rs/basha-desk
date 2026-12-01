import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDate, formatDateShort, formatMoney, formatMonth, formatNumber, toLatinDigits } from "../src/lib/format.ts";

describe("formatMoney (UI Spec §3.3)", () => {
  it("Bangla digits, Indian grouping, 2 decimals, ৳ prefix", () => {
    assert.equal(formatMoney("125000.00"), "৳ ১,২৫,০০০.০০");
    assert.equal(formatMoney("12500"), "৳ ১২,৫০০.০০");
    assert.equal(formatMoney("10000000.5"), "৳ ১,০০,০০,০০০.৫০");
  });
  it("English", () => {
    assert.equal(formatMoney("125000.00", "en"), "৳ 1,25,000.00");
  });
  it("keeps exact cents for large string amounts (no float loss)", () => {
    assert.equal(formatMoney("9999999999999.99", "en"), "৳ 99,99,99,99,99,999.99");
  });
  it("negatives and empties", () => {
    assert.equal(formatMoney("-18.88", "en"), "-৳ 18.88");
    assert.equal(formatMoney(null), "—");
    assert.equal(formatMoney("abc"), "—");
  });
});

describe("dates and numbers", () => {
  it("long and short dates in Bangla", () => {
    assert.match(formatDate("2026-10-27"), /২৭ অক্টোবর,? ২০২৬/);
    assert.equal(formatDateShort("2026-10-27"), "২৭/১০/২০২৬");
  });
  it("does not shift DATE values across timezones", () => {
    assert.equal(formatDateShort("2026-12-01T00:00:00.000Z", "en"), "01/12/2026");
  });
  it("months and counts", () => {
    assert.match(formatMonth("2026-12"), /ডিসেম্বর,? ২০২৬/);
    assert.equal(formatNumber(1250), "১,২৫০");
  });
  it("normalises Bangla digit input", () => {
    assert.equal(toLatinDigits("১২৫০০.৫০"), "12500.50");
  });
});
