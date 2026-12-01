// Subscription lifecycle — pure functions (DB ছাড়া), তাই unit test সহজ।
//
//   TRIALING ──(trialEndsAt পার)──┐
//   ACTIVE ──(currentPeriodEnd পার)┴─► PAST_DUE ──(grace দিন পার)─► tenant SUSPENDED
//   PAST_DUE / SUSPENDED ──(invoice paid)─► ACTIVE (+ tenant READY)
//
// Grace চলাকালীন workspace পুরোপুরি ব্যবহারযোগ্য (UI তে সতর্কবার্তা), grace শেষে suspend।

const DAY_MS = 24 * 60 * 60 * 1000;

export type LiveSubscriptionStatus = "TRIALING" | "ACTIVE" | "PAST_DUE";

export type SubscriptionDates = {
  status: LiveSubscriptionStatus;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
};

/** Calendar-month add in UTC (Feb 29 + 12 months → Mar 1, the JS Date overflow rule). */
export function addMonths(start: Date, months: number) {
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + months);
  return end;
}

export function addDays(start: Date, days: number) {
  return new Date(start.getTime() + days * DAY_MS);
}

/** যে তারিখ পর্যন্ত টাকা দেওয়া/ট্রায়াল আছে। */
export function paidThrough(sub: SubscriptionDates): Date | null {
  return sub.status === "TRIALING" ? sub.trialEndsAt ?? sub.currentPeriodEnd : sub.currentPeriodEnd;
}

export type AccessState =
  | { state: "ok"; paidThrough: Date | null; daysLeft: number | null }
  | { state: "grace"; paidThrough: Date; graceEndsAt: Date }
  | { state: "expired"; paidThrough: Date; graceEndsAt: Date };

export function accessState(sub: SubscriptionDates, now: Date, graceDays: number): AccessState {
  const end = paidThrough(sub);
  if (!end) return { state: "ok", paidThrough: null, daysLeft: null };
  if (now < end) {
    return { state: "ok", paidThrough: end, daysLeft: Math.ceil((end.getTime() - now.getTime()) / DAY_MS) };
  }
  const graceEndsAt = addDays(end, graceDays);
  return now < graceEndsAt
    ? { state: "grace", paidThrough: end, graceEndsAt }
    : { state: "expired", paidThrough: end, graceEndsAt };
}

export type LifecycleDecision = {
  /** subscription → PAST_DUE */
  markPastDue: boolean;
  /** tenant → SUSPENDED (grace শেষ) */
  suspendTenant: boolean;
  /** এই রানে পাঠানোর মতো রিমাইন্ডার (মেয়াদ শেষের X দিন আগে); idempotency কলারের দায়িত্ব */
  reminderDay: number | null;
};

/**
 * Daily job এর সিদ্ধান্ত। reminderDays বড় থেকে ছোট ক্রমে; সবচেয়ে কাছের যে threshold
 * পার হয়েছে সেটাই ফেরত (job ১ দিন মিস করলেও রিমাইন্ডার হারায় না, outbox চেক ডুপ্লিকেট আটকায়)।
 */
export function decideLifecycle(
  sub: SubscriptionDates,
  tenantStatus: string,
  now: Date,
  graceDays: number,
  reminderDays: readonly number[],
): LifecycleDecision {
  const access = accessState(sub, now, graceDays);
  if (access.state === "ok") {
    let reminderDay: number | null = null;
    if (access.daysLeft !== null) {
      for (const day of reminderDays) if (access.daysLeft <= day) reminderDay = day;
    }
    return { markPastDue: false, suspendTenant: false, reminderDay };
  }
  return {
    markPastDue: sub.status !== "PAST_DUE",
    suspendTenant: access.state === "expired" && tenantStatus === "READY",
    reminderDay: null,
  };
}

/** Downgrade/plan change: নতুন প্ল্যানের লিমিট বর্তমান ব্যবহারের নিচে হলে সেগুলোর তালিকা। */
export function limitViolations(
  usage: Record<string, number>,
  entitlements: readonly { key: string; valueInt: number | null; isUnlimited: boolean }[],
) {
  const violations: { key: string; used: number; limit: number }[] = [];
  for (const [key, used] of Object.entries(usage)) {
    const e = entitlements.find((x) => x.key === key);
    if (e?.isUnlimited) continue;
    const limit = e?.valueInt ?? 0;
    if (used > limit) violations.push({ key, used, limit });
  }
  return violations;
}
