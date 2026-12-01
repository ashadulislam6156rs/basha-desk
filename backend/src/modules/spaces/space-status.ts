// Space status state machine (AppFlow §4.4) — pure, DB ছাড়া।
//
//   VACANT ─[reserve]─► RESERVED ─[release]─► VACANT
//   VACANT / RESERVED ─(occupy: agreement ACTIVE)─► OCCUPIED ─(vacate: agreement ENDED)─► VACANT
//   VACANT / RESERVED ─[start_maintenance]─► MAINTENANCE ─[end_maintenance]─► VACANT
//
// occupy/vacate শুধু Agreement module (system) চালায়; staff API থেকে সরাসরি নয়।
import { AppError } from "../../common/app-error.js";

export type SpaceStatus = "VACANT" | "OCCUPIED" | "RESERVED" | "MAINTENANCE";

export const MANUAL_ACTIONS = ["reserve", "release", "start_maintenance", "end_maintenance"] as const;
export const SYSTEM_ACTIONS = ["occupy", "vacate"] as const;
export type ManualSpaceAction = (typeof MANUAL_ACTIONS)[number];
export type SpaceAction = ManualSpaceAction | (typeof SYSTEM_ACTIONS)[number];

export const SPACE_TRANSITIONS: Record<SpaceAction, { from: readonly SpaceStatus[]; to: SpaceStatus }> = {
  reserve: { from: ["VACANT"], to: "RESERVED" },
  release: { from: ["RESERVED"], to: "VACANT" },
  start_maintenance: { from: ["VACANT", "RESERVED"], to: "MAINTENANCE" },
  end_maintenance: { from: ["MAINTENANCE"], to: "VACANT" },
  occupy: { from: ["VACANT", "RESERVED"], to: "OCCUPIED" },
  vacate: { from: ["OCCUPIED"], to: "VACANT" },
};

/** বৈধ হলে নতুন status, নইলে 409 ERR_INVALID_STATE। */
export function nextSpaceStatus(current: SpaceStatus, action: SpaceAction): SpaceStatus {
  const rule = SPACE_TRANSITIONS[action];
  if (!rule.from.includes(current)) {
    throw new AppError(
      409,
      "ERR_INVALID_STATE",
      "Invalid State",
      current === "OCCUPIED" && action !== "vacate"
        ? "This space has a running agreement. End the agreement first."
        : `Cannot ${action.replace("_", " ")} a space that is ${current}.`,
    );
  }
  return rule.to;
}

/** এই status এ space আর্কাইভ/মোছা যায়? (চলমান বা প্রতিশ্রুত ভাড়া থাকলে না) */
export function isRemovableStatus(status: SpaceStatus) {
  return status === "VACANT" || status === "MAINTENANCE";
}
