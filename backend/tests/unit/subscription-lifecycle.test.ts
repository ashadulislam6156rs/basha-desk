import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  accessState,
  addMonths,
  decideLifecycle,
  limitViolations,
} from "../../src/modules/platform-billing/subscription-lifecycle.js";

const d = (iso: string) => new Date(iso);
const GRACE = 14;
const REMIND = [30, 7, 1];

describe("addMonths", () => {
  it("adds one calendar year for the default 12-month trial", () => {
    assert.equal(addMonths(d("2026-12-01T10:00:00Z"), 12).toISOString(), "2027-12-01T10:00:00.000Z");
  });
  it("rolls Feb 29 over to Mar 1 in a non-leap year", () => {
    assert.equal(addMonths(d("2028-02-29T00:00:00Z"), 12).toISOString(), "2029-03-01T00:00:00.000Z");
  });
});

describe("accessState", () => {
  const trial = { status: "TRIALING" as const, trialEndsAt: d("2027-12-01T00:00:00Z"), currentPeriodEnd: d("2027-12-01T00:00:00Z") };

  it("is ok before the trial ends, with days left", () => {
    const s = accessState(trial, d("2027-11-24T00:00:00Z"), GRACE);
    assert.equal(s.state, "ok");
    assert.equal(s.state === "ok" && s.daysLeft, 7);
  });
  it("is grace right after the trial ends", () => {
    assert.equal(accessState(trial, d("2027-12-05T00:00:00Z"), GRACE).state, "grace");
  });
  it("is expired once the grace period passes", () => {
    assert.equal(accessState(trial, d("2027-12-15T00:00:00Z"), GRACE).state, "expired");
  });
  it("uses currentPeriodEnd for paid subscriptions", () => {
    const active = { status: "ACTIVE" as const, trialEndsAt: d("2020-01-01T00:00:00Z"), currentPeriodEnd: d("2028-06-01T00:00:00Z") };
    assert.equal(accessState(active, d("2028-01-01T00:00:00Z"), GRACE).state, "ok");
  });
});

describe("decideLifecycle", () => {
  const trial = { status: "TRIALING" as const, trialEndsAt: d("2027-12-01T00:00:00Z"), currentPeriodEnd: null };

  it("does nothing far from the end", () => {
    assert.deepEqual(decideLifecycle(trial, "READY", d("2027-06-01T00:00:00Z"), GRACE, REMIND), {
      markPastDue: false,
      suspendTenant: false,
      reminderDay: null,
    });
  });
  it("picks the tightest reminder threshold that has been crossed", () => {
    assert.equal(decideLifecycle(trial, "READY", d("2027-11-05T00:00:00Z"), GRACE, REMIND).reminderDay, 30);
    assert.equal(decideLifecycle(trial, "READY", d("2027-11-26T00:00:00Z"), GRACE, REMIND).reminderDay, 7);
    assert.equal(decideLifecycle(trial, "READY", d("2027-11-30T12:00:00Z"), GRACE, REMIND).reminderDay, 1);
  });
  it("marks PAST_DUE in grace without suspending", () => {
    const r = decideLifecycle(trial, "READY", d("2027-12-03T00:00:00Z"), GRACE, REMIND);
    assert.equal(r.markPastDue, true);
    assert.equal(r.suspendTenant, false);
  });
  it("suspends a READY tenant after grace", () => {
    const pastDue = { ...trial, status: "PAST_DUE" as const, currentPeriodEnd: d("2027-12-01T00:00:00Z") };
    const r = decideLifecycle(pastDue, "READY", d("2027-12-20T00:00:00Z"), GRACE, REMIND);
    assert.equal(r.markPastDue, false);
    assert.equal(r.suspendTenant, true);
  });
  it("does not re-suspend an already suspended tenant", () => {
    const pastDue = { ...trial, status: "PAST_DUE" as const, currentPeriodEnd: d("2027-12-01T00:00:00Z") };
    assert.equal(decideLifecycle(pastDue, "SUSPENDED", d("2027-12-20T00:00:00Z"), GRACE, REMIND).suspendTenant, false);
  });
});

describe("limitViolations", () => {
  const plan = [
    { key: "max_properties", valueInt: 3, isUnlimited: false },
    { key: "max_spaces", valueInt: 60, isUnlimited: false },
    { key: "max_staff_users", valueInt: null, isUnlimited: true },
  ];
  it("lists every limit the current usage exceeds", () => {
    assert.deepEqual(limitViolations({ max_properties: 5, max_spaces: 60, max_staff_users: 99 }, plan), [
      { key: "max_properties", used: 5, limit: 3 },
    ]);
  });
  it("treats a missing entitlement as zero allowed", () => {
    assert.deepEqual(limitViolations({ max_widgets: 1 }, plan), [{ key: "max_widgets", used: 1, limit: 0 }]);
  });
});
