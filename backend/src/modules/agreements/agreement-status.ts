// Agreement state machine (AppFlow §4.6) — pure, DB ছাড়া।
//
//   DRAFT ─[activate]─► ACTIVE ─[give_notice]─► ENDING ─[end]─► ENDED
//                         │  ▲                    │
//                         │  └──[withdraw_notice]─┘
//                         └─────────[end]──────────────────► ENDED   (নোটিশ ছাড়াই move-out)
//   DRAFT ─[cancel]─► CANCELLED
//   ACTIVE ─[cancel + কারণ; কোনো invoice নেই]─► CANCELLED
import { AppError } from "../../common/app-error.js";

export type AgreementStatus = "DRAFT" | "ACTIVE" | "ENDING" | "ENDED" | "CANCELLED";
export type AgreementAction = "activate" | "give_notice" | "withdraw_notice" | "end" | "cancel";

export const AGREEMENT_TRANSITIONS: Record<AgreementAction, { from: readonly AgreementStatus[]; to: AgreementStatus }> = {
  activate: { from: ["DRAFT"], to: "ACTIVE" },
  give_notice: { from: ["ACTIVE"], to: "ENDING" },
  withdraw_notice: { from: ["ENDING"], to: "ACTIVE" },
  end: { from: ["ACTIVE", "ENDING"], to: "ENDED" },
  cancel: { from: ["DRAFT", "ACTIVE"], to: "CANCELLED" },
};

/** চুক্তি চলমান (space দখলে, invoice হবে)। */
export const RUNNING_STATUSES: readonly AgreementStatus[] = ["ACTIVE", "ENDING"];

export function nextAgreementStatus(current: AgreementStatus, action: AgreementAction): AgreementStatus {
  const rule = AGREEMENT_TRANSITIONS[action];
  if (!rule.from.includes(current)) {
    throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", `Cannot ${action.replace("_", " ")} an agreement that is ${current}.`);
  }
  return rule.to;
}

/** "AG-2026-0007" */
export function formatAgreementNumber(year: number, seq: number) {
  return `AG-${year}-${String(seq).padStart(4, "0")}`;
}

/** UTC মধ্যরাত (Postgres DATE)। */
export function dateOnly(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
