import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AGREEMENT_TRANSITIONS,
  formatAgreementNumber,
  nextAgreementStatus,
  type AgreementAction,
  type AgreementStatus,
} from "../../src/modules/agreements/agreement-status.js";

const STATUSES: AgreementStatus[] = ["DRAFT", "ACTIVE", "ENDING", "ENDED", "CANCELLED"];

// AppFlow §4.6 (+ নোটিশ ছাড়া সরাসরি end, নোটিশ প্রত্যাহার)
const EXPECTED: Record<string, AgreementStatus> = {
  "DRAFT:activate": "ACTIVE",
  "DRAFT:cancel": "CANCELLED",
  "ACTIVE:give_notice": "ENDING",
  "ACTIVE:end": "ENDED",
  "ACTIVE:cancel": "CANCELLED",
  "ENDING:withdraw_notice": "ACTIVE",
  "ENDING:end": "ENDED",
};

describe("agreement status machine", () => {
  for (const from of STATUSES) {
    for (const action of Object.keys(AGREEMENT_TRANSITIONS) as AgreementAction[]) {
      const expected = EXPECTED[`${from}:${action}`];
      it(`${from} --${action}--> ${expected ?? "rejected"}`, () => {
        if (expected) assert.equal(nextAgreementStatus(from, action), expected);
        else assert.throws(() => nextAgreementStatus(from, action), (e: unknown) => (e as { code: string }).code === "ERR_INVALID_STATE");
      });
    }
  }

  it("ENDED and CANCELLED are terminal", () => {
    for (const from of ["ENDED", "CANCELLED"] as const) {
      for (const action of Object.keys(AGREEMENT_TRANSITIONS) as AgreementAction[]) {
        assert.throws(() => nextAgreementStatus(from, action));
      }
    }
  });

  it("formats agreement numbers", () => {
    assert.equal(formatAgreementNumber(2026, 7), "AG-2026-0007");
    assert.equal(formatAgreementNumber(2027, 12345), "AG-2027-12345");
  });
});
