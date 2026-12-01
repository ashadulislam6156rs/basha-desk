import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isRemovableStatus, nextSpaceStatus, SPACE_TRANSITIONS, type SpaceAction, type SpaceStatus } from "../../src/modules/spaces/space-status.js";

const STATUSES: SpaceStatus[] = ["VACANT", "OCCUPIED", "RESERVED", "MAINTENANCE"];

// AppFlow §4.4 থেকে হাতে লেখা প্রত্যাশিত টেবিল: [from, action] → to (না থাকলে অবৈধ)
const EXPECTED: Record<string, SpaceStatus> = {
  "VACANT:reserve": "RESERVED",
  "RESERVED:release": "VACANT",
  "VACANT:start_maintenance": "MAINTENANCE",
  "RESERVED:start_maintenance": "MAINTENANCE",
  "MAINTENANCE:end_maintenance": "VACANT",
  "VACANT:occupy": "OCCUPIED",
  "RESERVED:occupy": "OCCUPIED",
  "OCCUPIED:vacate": "VACANT",
};

describe("space status machine", () => {
  for (const from of STATUSES) {
    for (const action of Object.keys(SPACE_TRANSITIONS) as SpaceAction[]) {
      const expected = EXPECTED[`${from}:${action}`];
      it(`${from} --${action}--> ${expected ?? "rejected"}`, () => {
        if (expected) assert.equal(nextSpaceStatus(from, action), expected);
        else assert.throws(() => nextSpaceStatus(from, action), (e: unknown) => (e as { code: string }).code === "ERR_INVALID_STATE");
      });
    }
  }

  it("never lets a manual action take a space out of OCCUPIED", () => {
    for (const action of ["reserve", "release", "start_maintenance", "end_maintenance"] as const) {
      assert.throws(
        () => nextSpaceStatus("OCCUPIED", action),
        (e: unknown) => /running agreement/.test((e as { detail: string }).detail),
      );
    }
  });

  it("only vacant or maintenance spaces are removable", () => {
    assert.deepEqual(STATUSES.filter(isRemovableStatus), ["VACANT", "MAINTENANCE"]);
  });
});
