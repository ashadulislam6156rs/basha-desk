import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildMonthlyInvoice,
  dueMonths,
  formatInvoiceNumber,
  prorate,
  todayIn,
  ymd,
  type CalcAgreement,
  type CalcCharge,
  type CalcSpace,
} from "../../src/modules/billing/invoice-calc.js";

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const RENT = "rent-type";
const GAS = "gas-type";

const agreement = (over: Partial<CalcAgreement> = {}): CalcAgreement => ({
  startDate: d("2026-12-01"),
  endDate: null,
  billingDay: 1,
  dueDays: 7,
  ...over,
});
const space = (over: Partial<CalcSpace> = {}): CalcSpace => ({
  spaceId: "s1",
  code: "A1",
  rentAmount: "15000.00",
  fromDate: d("2026-12-01"),
  toDate: null,
  ...over,
});
const gas = (over: Partial<CalcCharge> = {}): CalcCharge => ({
  chargeTypeId: GAS,
  name: "Gas",
  amount: "1080.00",
  frequency: "MONTHLY",
  startDate: d("2026-12-01"),
  endDate: null,
  ...over,
});
const amounts = (inv: ReturnType<typeof buildMonthlyInvoice>) => inv!.lines.map((l) => l.amount.toFixed(2));

describe("prorate (half-up, line level)", () => {
  it("returns the full amount for a full month", () => {
    assert.equal(prorate("15000", 31, 31).toFixed(2), "15000.00");
  });
  it("prorates by days and rounds half-up", () => {
    assert.equal(prorate("15000", 16, 31).toFixed(2), "7741.94"); // 7741.935… → .94
    assert.equal(prorate("100", 1, 8).toFixed(2), "12.50");
    assert.equal(prorate("0.05", 1, 2).toFixed(2), "0.03"); // 0.025 → 0.03 (half-up, not banker's)
  });
  it("does not drift like floating point", () => {
    assert.equal(prorate("0.1", 3, 3).plus(prorate("0.2", 3, 3)).toFixed(2), "0.30");
  });
});

describe("buildMonthlyInvoice", () => {
  it("bills a full month in advance on the billing day", () => {
    const inv = buildMonthlyInvoice({ year: 2026, month: 11 }, agreement({ billingDay: 5 }), [space()], [gas()], RENT)!;
    assert.deepEqual(amounts(inv), ["15000.00", "1080.00"]);
    assert.equal(inv.subtotal.toFixed(2), "16080.00");
    assert.equal(ymd(inv.periodStart), "2026-12-01");
    assert.equal(ymd(inv.periodEnd), "2026-12-31");
    assert.equal(ymd(inv.issueDate), "2026-12-05");
    assert.equal(ymd(inv.dueDate), "2026-12-12");
    assert.equal(inv.lines[0].chargeTypeId, RENT);
  });

  it("prorates a mid-month start and issues on the start date, not before", () => {
    const a = agreement({ startDate: d("2026-12-16"), billingDay: 1 });
    const inv = buildMonthlyInvoice({ year: 2026, month: 11 }, a, [space({ fromDate: d("2026-12-16") })], [gas({ startDate: d("2026-12-16") })], RENT)!;
    assert.deepEqual(amounts(inv), ["7741.94", "557.42"]); // 16/31 days
    assert.equal(inv.subtotal.toFixed(2), "8299.36", "subtotal = sum of rounded lines");
    assert.equal(ymd(inv.periodStart), "2026-12-16");
    assert.equal(ymd(inv.issueDate), "2026-12-16");
    assert.match(inv.lines[0].description, /16\/31 days/);
  });

  it("prorates the final month on move-out", () => {
    const a = agreement({ endDate: d("2027-02-10") });
    const inv = buildMonthlyInvoice({ year: 2027, month: 1 }, a, [space({ toDate: d("2027-02-10") })], [], RENT)!;
    assert.deepEqual(amounts(inv), ["5357.14"]); // 15000 × 10/28
    assert.equal(ymd(inv.periodEnd), "2027-02-10");
  });

  it("uses 29 days for February in a leap year", () => {
    const a = agreement({ startDate: d("2028-02-15") });
    const inv = buildMonthlyInvoice({ year: 2028, month: 1 }, a, [space({ fromDate: d("2028-02-15") })], [], RENT)!;
    assert.match(inv.lines[0].description, /15\/29 days/);
    assert.deepEqual(amounts(inv), ["7758.62"]);
  });

  it("returns null outside the agreement", () => {
    assert.equal(buildMonthlyInvoice({ year: 2026, month: 10 }, agreement(), [space()], [], RENT), null);
    assert.equal(buildMonthlyInvoice({ year: 2027, month: 3 }, agreement({ endDate: d("2027-02-28") }), [space()], [], RENT), null);
  });

  it("bills a charge only while it runs", () => {
    const a = agreement();
    const ended = gas({ endDate: d("2027-01-15") });
    assert.deepEqual(amounts(buildMonthlyInvoice({ year: 2027, month: 0 }, a, [space()], [ended], RENT)), ["15000.00", "522.58"]); // 15/31
    assert.deepEqual(amounts(buildMonthlyInvoice({ year: 2027, month: 1 }, a, [space()], [ended], RENT)), ["15000.00"]);
  });

  it("bills quarterly, yearly and one-time charges in full on their months", () => {
    const a = agreement();
    const charges = [
      gas({ chargeTypeId: "q", name: "Maintenance", frequency: "QUARTERLY", amount: "3000" }),
      gas({ chargeTypeId: "y", name: "Insurance", frequency: "YEARLY", amount: "6000" }),
      gas({ chargeTypeId: "o", name: "Move-in", frequency: "ONE_TIME", amount: "2000" }),
    ];
    const types = (m: number, y = 2026) => buildMonthlyInvoice({ year: y, month: m }, a, [], charges, RENT)!.lines.map((l) => l.chargeTypeId);
    assert.deepEqual(types(11), ["q", "y", "o"]); // Dec 2026: সব শুরু
    assert.deepEqual(types(0, 2027), []);
    assert.deepEqual(types(2, 2027), ["q"]); // Mar 2027
    assert.deepEqual(types(11, 2027), ["q", "y"]); // Dec 2027
  });

  it("bills each space of a multi-space agreement", () => {
    const inv = buildMonthlyInvoice({ year: 2026, month: 11 }, agreement(), [space(), space({ spaceId: "s2", code: "P1", rentAmount: "2000" })], [], RENT)!;
    assert.deepEqual(amounts(inv), ["15000.00", "2000.00"]);
    assert.equal(inv.subtotal.toFixed(2), "17000.00");
  });
});

describe("dueMonths", () => {
  const months = (a: CalcAgreement, today: string) => dueMonths(a, d(today)).map((m) => `${m.year}-${m.month + 1}`);

  it("waits for the billing day", () => {
    assert.deepEqual(months(agreement({ billingDay: 5 }), "2026-12-04"), []);
    assert.deepEqual(months(agreement({ billingDay: 5 }), "2026-12-05"), ["2026-12"]);
  });
  it("catches up missed months", () => {
    assert.deepEqual(months(agreement(), "2027-02-20"), ["2026-12", "2027-1", "2027-2"]);
  });
  it("does not bill a future start early", () => {
    assert.deepEqual(months(agreement({ startDate: d("2026-12-20") }), "2026-12-10"), []);
    assert.deepEqual(months(agreement({ startDate: d("2026-12-20") }), "2026-12-20"), ["2026-12"]);
  });
  it("stops after the end date", () => {
    assert.deepEqual(months(agreement({ endDate: d("2027-01-10") }), "2027-05-01"), ["2026-12", "2027-1"]);
  });
  it("caps catch-up to 12 months back", () => {
    assert.equal(dueMonths(agreement({ startDate: d("2020-01-01") }), d("2026-12-15")).length, 13);
  });
});

describe("helpers", () => {
  it("todayIn uses the tenant's timezone", () => {
    // 2026-12-01 19:30 UTC = 2026-12-02 01:30 in Dhaka
    assert.equal(ymd(todayIn("Asia/Dhaka", new Date("2026-12-01T19:30:00Z"))), "2026-12-02");
    assert.equal(ymd(todayIn("UTC", new Date("2026-12-01T19:30:00Z"))), "2026-12-01");
  });
  it("formats invoice numbers", () => {
    assert.equal(formatInvoiceNumber(2026, 123), "INV-2026-000123");
  });
});
