// Invoice হিসাব (Plan P2-12) — pure, DB ছাড়া। সব টাকা Decimal এ (TRD §2.5: JS number নিষেধ)।
//
// নিয়ম:
//  - মেয়াদ = ক্যালেন্ডার মাস, ভাড়া অগ্রিম: মাস M এর invoice মাস M এর billing day তে।
//  - মাসের মাঝে শুরু/শেষ হলে দিন হিসাবে আনুপাতিক: amount × দিন / মাসের মোট দিন।
//  - Rounding half-up ২ দশমিক, শুধু line স্তরে; subtotal = line এর যোগফল (TRD §2.5-৩)।
//  - Issue তারিখ = max(মাসের billing day, মেয়াদের প্রথম দিন): মাসের ২০ তারিখে শুরু হলে
//    প্রথম invoice ২০ তারিখে, ১ তারিখে আগাম নয়।
//  - QUARTERLY/YEARLY charge: শুরুর মাস থেকে প্রতি ৩/১২ মাসে পুরো amount (আনুপাতিক নয়)।
//    ONE_TIME: শুরুর মাসে একবার পুরো amount।
import { Prisma } from "@prisma/client";

const D = Prisma.Decimal;
type Decimal = Prisma.Decimal;
type Money = Decimal | string | number;

const DAY_MS = 86_400_000;

/** তারিখগুলো সব UTC মধ্যরাতে (Postgres DATE)। */
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, day: number) => new Date(Date.UTC(y, m, day));
const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY_MS) + 1; // দুই প্রান্তসহ
const maxDate = (a: Date, b: Date) => (a > b ? a : b);
const minDate = (a: Date, b: Date) => (a < b ? a : b);

export type BillingMonth = { year: number; month: number }; // month: 0-11

export function monthBounds({ year, month }: BillingMonth) {
  const start = utc(year, month, 1);
  const end = utc(year, month + 1, 0);
  return { start, end, days: end.getUTCDate() };
}

export const monthOf = (d: Date): BillingMonth => ({ year: d.getUTCFullYear(), month: d.getUTCMonth() });
const monthIndex = (m: BillingMonth) => m.year * 12 + m.month;
const addMonths = (m: BillingMonth, n: number): BillingMonth => {
  const i = monthIndex(m) + n;
  return { year: Math.floor(i / 12), month: ((i % 12) + 12) % 12 };
};

export const roundMoney = (v: Decimal) => v.toDecimalPlaces(2, D.ROUND_HALF_UP);

/** মাসের কোন অংশ [from, to] এর ভেতরে: দিন সংখ্যা ও আনুপাতিক অংশ। ভেতরে না পড়লে null। */
export function overlap(month: BillingMonth, from: Date, to: Date | null) {
  const { start, end, days } = monthBounds(month);
  const s = maxDate(start, from);
  const e = to ? minDate(end, to) : end;
  if (e < s) return null;
  const covered = daysBetween(s, e);
  return { start: s, end: e, covered, days, full: covered === days };
}

/** amount × covered/days, half-up। */
export function prorate(amount: Money, covered: number, days: number): Decimal {
  return covered === days ? roundMoney(new D(amount)) : roundMoney(new D(amount).times(covered).div(days));
}

export type CalcAgreement = {
  startDate: Date;
  endDate: Date | null;
  billingDay: number;
  dueDays: number;
};
export type CalcSpace = { spaceId: string; code: string; rentAmount: Money; fromDate: Date; toDate: Date | null };
export type CalcCharge = {
  chargeTypeId: string;
  name: string;
  amount: Money;
  frequency: "MONTHLY" | "QUARTERLY" | "YEARLY" | "ONE_TIME";
  startDate: Date;
  endDate: Date | null;
  description?: string | null;
};
export type CalcLine = { chargeTypeId: string; description: string; quantity: Decimal; unitAmount: Decimal; amount: Decimal; sort: number };
export type CalcInvoice = {
  periodStart: Date;
  periodEnd: Date;
  issueDate: Date;
  dueDate: Date;
  lines: CalcLine[];
  subtotal: Decimal;
};

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const label = (m: BillingMonth) => `${MONTH_NAMES[m.month]} ${m.year}`;

/**
 * এক চুক্তির এক মাসের invoice। মাসটা চুক্তির মেয়াদের বাইরে হলে null।
 * rentChargeTypeId: tenant এর RENT charge type।
 */
export function buildMonthlyInvoice(
  month: BillingMonth,
  agreement: CalcAgreement,
  spaces: CalcSpace[],
  charges: CalcCharge[],
  rentChargeTypeId: string,
): CalcInvoice | null {
  const period = overlap(month, agreement.startDate, agreement.endDate);
  if (!period) return null;

  const lines: CalcLine[] = [];
  const add = (chargeTypeId: string, description: string, amount: Decimal) =>
    lines.push({ chargeTypeId, description, quantity: new D(1), unitAmount: amount, amount, sort: lines.length });
  const partial = (o: { covered: number; days: number; full: boolean }) => (o.full ? "" : ` (${o.covered}/${o.days} days)`);

  for (const s of spaces) {
    const o = overlap(month, maxDate(s.fromDate, period.start), s.toDate ? minDate(s.toDate, period.end) : period.end);
    if (!o) continue;
    add(rentChargeTypeId, `Rent — ${s.code} — ${label(month)}${partial(o)}`, prorate(s.rentAmount, o.covered, o.days));
  }

  for (const c of charges) {
    const name = c.description ? `${c.name} — ${c.description}` : c.name;
    if (c.frequency === "MONTHLY") {
      const o = overlap(month, maxDate(c.startDate, period.start), c.endDate ? minDate(c.endDate, period.end) : period.end);
      if (o) add(c.chargeTypeId, `${name} — ${label(month)}${partial(o)}`, prorate(c.amount, o.covered, o.days));
      continue;
    }
    // পুরো amount, শুধু নির্দিষ্ট মাসে; মেয়াদের ভেতরে পড়তে হবে
    const startMonth = monthOf(c.startDate);
    const diff = monthIndex(month) - monthIndex(startMonth);
    const step = c.frequency === "QUARTERLY" ? 3 : c.frequency === "YEARLY" ? 12 : 0;
    const due = c.frequency === "ONE_TIME" ? diff === 0 : diff >= 0 && diff % step === 0;
    const active = !c.endDate || c.endDate >= period.start;
    if (due && active && c.startDate <= period.end) add(c.chargeTypeId, `${name} — ${label(month)}`, roundMoney(new D(c.amount)));
  }

  const subtotal = lines.reduce((sum, l) => sum.plus(l.amount), new D(0));
  const billingDate = utc(month.year, month.month, agreement.billingDay);
  const issueDate = maxDate(billingDate, period.start);
  const dueDate = new Date(issueDate.getTime() + agreement.dueDays * DAY_MS);
  return { periodStart: period.start, periodEnd: period.end, issueDate, dueDate, lines, subtotal };
}

/**
 * `today` পর্যন্ত কোন মাসগুলোর invoice হওয়ার কথা: চুক্তির প্রথম মাস থেকে, যেসব মাসের
 * issue তারিখ এসে গেছে। পেছনে সর্বোচ্চ `maxBackMonths` (ভুলে পুরনো তারিখের চুক্তিতে হাজারো invoice নয়)।
 */
export function dueMonths(agreement: CalcAgreement, today: Date, maxBackMonths = 12): BillingMonth[] {
  const first = monthOf(agreement.startDate);
  const current = monthOf(today);
  const last = agreement.endDate && agreement.endDate < today ? monthOf(agreement.endDate) : current;
  const from = monthIndex(first) < monthIndex(current) - maxBackMonths ? addMonths(current, -maxBackMonths) : first;
  const months: BillingMonth[] = [];
  for (let m = from; monthIndex(m) <= monthIndex(last); m = addMonths(m, 1)) {
    const period = overlap(m, agreement.startDate, agreement.endDate);
    if (!period) continue;
    const issueDate = maxDate(utc(m.year, m.month, agreement.billingDay), period.start);
    if (issueDate <= today) months.push(m);
  }
  return months;
}

/** একটা IANA timezone এ আজকের তারিখ, UTC মধ্যরাত হিসেবে (Asia/Dhaka তে রাত ১টায় UTC এখনো আগের দিন)। */
export function todayIn(timeZone: string, now = new Date()) {
  const ymdStr = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return new Date(`${ymdStr}T00:00:00Z`);
}

/** "INV-2026-000123" */
export const formatInvoiceNumber = (year: number, seq: number) => `INV-${year}-${String(seq).padStart(6, "0")}`;
