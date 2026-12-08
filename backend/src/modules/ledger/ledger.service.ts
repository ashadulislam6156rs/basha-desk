import { Prisma, type JournalSource, type LedgerAccountType, type PaymentMethod } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { paginationMeta, type ListQuery } from "../../common/list-query.js";
import { LEDGER_ACCOUNTS } from "../platform-tenants/tenant-defaults.js";

type Tx = Prisma.TransactionClient;
const D = Prisma.Decimal;
const ZERO = new D(0);

/** journal লিখতে যা লাগে: tenant + (থাকলে) কে করল। System/job এ userId থাকে না। */
export type LedgerActor = { tenantId: string; userId?: string };

export type JournalLine = { account: string; debit?: Prisma.Decimal.Value; credit?: Prisma.Decimal.Value; propertyId?: string | null };

// ------------------------------------------------------------------ accounts

/** code → id। tenant এর system account কম থাকলে (পুরনো tenant) ডিফল্টগুলো যোগ করে নেয়। */
async function accountIds(tx: Tx, tenantId: string) {
  let rows = await tx.ledgerAccount.findMany({ where: { tenantId }, select: { id: true, code: true } });
  if (LEDGER_ACCOUNTS.some((a) => !rows.some((r) => r.code === a.code))) {
    for (const a of LEDGER_ACCOUNTS) await tx.ledgerAccount.upsert({ where: { tenantId_code: { tenantId, code: a.code } }, create: { tenantId, ...a, isSystem: true }, update: {} });
    rows = await tx.ledgerAccount.findMany({ where: { tenantId }, select: { id: true, code: true } });
  }
  return new Map(rows.map((r) => [r.code, r.id]));
}

/** পেমেন্ট পদ্ধতি → যে asset account এ টাকা আসে/যায়। */
export const assetAccountFor = (method: PaymentMethod | null | undefined) =>
  method === "BANK" || method === "CARD" ? "1010" : method === "BKASH" || method === "NAGAD" || method === "ROCKET" ? "1020" : "1000";

const INCOME_BY_CATEGORY: Record<string, string> = { RENT: "4000", SERVICE_CHARGE: "4100", ELECTRICITY: "4200", GAS: "4200", WATER: "4200", PARKING: "4300", LATE_FEE: "4400", OTHER: "4900" };
export const incomeAccountFor = (category: string) => INCOME_BY_CATEGORY[category] ?? "4900";

const EXPENSE_BY_CATEGORY: Record<string, string> = { MAINTENANCE: "5000", UTILITIES: "5100", SALARY: "5200", TAX: "5300", CLEANING: "5400", SECURITY: "5400" };
export const expenseAccountFor = (categoryCode: string) => EXPENSE_BY_CATEGORY[categoryCode] ?? "5900";

// ------------------------------------------------------------------ posting

const money = (v: Prisma.Decimal.Value | undefined) => new D(v ?? 0);

/**
 * Double-entry journal পোস্ট। Σdebit = Σcredit না হলে ব্যর্থ। শূন্য লাইন বাদ যায়;
 * সবই শূন্য হলে কিছু লেখে না (null)। কোনো ব্যবসায়িক কাজের একই transaction এ ডাকুন।
 */
export async function postJournal(tx: Tx, actor: LedgerActor, input: { sourceType: JournalSource; sourceId: string; description?: string; lines: JournalLine[] }) {
  const lines = input.lines.map((l) => ({ ...l, debit: money(l.debit), credit: money(l.credit) })).filter((l) => !l.debit.isZero() || !l.credit.isZero());
  if (!lines.length) return null;
  if (lines.some((l) => l.debit.lt(0) || l.credit.lt(0) || (!l.debit.isZero() && !l.credit.isZero()))) throw new AppError(500, "ERR_LEDGER_LINE", "Ledger Error", "Each ledger line must carry exactly one positive side.");
  const debit = lines.reduce((s, l) => s.plus(l.debit), ZERO);
  const credit = lines.reduce((s, l) => s.plus(l.credit), ZERO);
  if (!debit.eq(credit)) throw new AppError(500, "ERR_LEDGER_UNBALANCED", "Ledger Error", `Journal is unbalanced (debit ${debit.toFixed(2)} ≠ credit ${credit.toFixed(2)}).`);
  const ids = await accountIds(tx, actor.tenantId);
  const journal = await tx.journal.create({ data: { tenantId: actor.tenantId, sourceType: input.sourceType, sourceId: input.sourceId, description: input.description ?? null, createdById: actor.userId ?? null }, select: { id: true } });
  await tx.ledgerEntry.createMany({
    data: lines.map((l) => {
      const accountId = ids.get(l.account);
      if (!accountId) throw new AppError(500, "ERR_LEDGER_ACCOUNT", "Ledger Error", `Ledger account ${l.account} is missing.`);
      return { tenantId: actor.tenantId, journalId: journal.id, accountId, propertyId: l.propertyId ?? null, debit: l.debit, credit: l.credit };
    }),
  });
  return journal.id;
}

/** একই উৎসের journal আগে থেকে আছে কি (idempotent posting/backfill এর জন্য)। */
export async function hasJournal(tx: Tx, tenantId: string, sourceType: JournalSource, sourceId: string) {
  return (await tx.journal.count({ where: { tenantId, sourceType, sourceId } })) > 0;
}

/**
 * উৎসের (source) সব এখনো-অ-reverse journal উল্টে দেয় (debit↔credit)। Append-only: নতুন journal লেখা হয়,
 * মূলটিতে শুধু reversedByJournalId বসে। `reverseAs` হলো উল্টানো journal এর sourceType (যেমন PAYMENT_VOID)।
 */
export async function reverseJournalsOf(tx: Tx, actor: LedgerActor, source: { sourceType: JournalSource; sourceId: string }, reverseAs: JournalSource, reason?: string) {
  const originals = await tx.journal.findMany({
    where: {
      tenantId: actor.tenantId, sourceType: source.sourceType, sourceId: source.sourceId, reversedByJournalId: null,
      // উল্টানো journal নিজে (একই sourceType হলে, যেমন EXPENSE) আবার উল্টানো যাবে না
      OR: [{ description: null }, { description: { not: { startsWith: "Reversal" } } }],
    },
    select: { id: true, description: true, ledgerEntrysByJournal: { select: { accountId: true, propertyId: true, debit: true, credit: true } } },
    orderBy: { createdAt: "asc" },
  });
  for (const original of originals) {
    const reversal = await tx.journal.create({
      data: { tenantId: actor.tenantId, sourceType: reverseAs, sourceId: source.sourceId, description: `Reversal${reason ? `: ${reason}` : ""}${original.description ? ` (${original.description})` : ""}`, createdById: actor.userId ?? null },
      select: { id: true },
    });
    await tx.ledgerEntry.createMany({ data: original.ledgerEntrysByJournal.map((e) => ({ tenantId: actor.tenantId, journalId: reversal.id, accountId: e.accountId, propertyId: e.propertyId, debit: e.credit, credit: e.debit })) });
    await tx.journal.update({ where: { id: original.id }, data: { reversedByJournalId: reversal.id } });
  }
  return originals.length;
}

// ------------------------------------------------------------------ reads

const NORMAL_DEBIT: Record<LedgerAccountType, boolean> = { ASSET: true, EXPENSE: true, LIABILITY: false, INCOME: false, EQUITY: false };
const balanceOf = (type: LedgerAccountType, debit: Prisma.Decimal, credit: Prisma.Decimal) => (NORMAL_DEBIT[type] ? debit.minus(credit) : credit.minus(debit));

type Range = { propertyId?: string; from?: Date; to?: Date };
const entryWhere = (tenantId: string, r: Range): Prisma.LedgerEntryWhereInput => ({
  tenantId,
  ...(r.propertyId ? { propertyId: r.propertyId } : {}),
  ...(r.from || r.to ? { createdAt: { ...(r.from ? { gte: r.from } : {}), ...(r.to ? { lt: new Date(r.to.getTime() + 86_400_000) } : {}) } } : {}),
});

/** প্রতিটি account এর মোট debit/credit ও স্বাভাবিক দিকের ব্যালান্স। */
export async function accountBalances(tx: Tx, tenantId: string, range: Range = {}) {
  const [accounts, sums] = await Promise.all([
    tx.ledgerAccount.findMany({ where: { tenantId }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true, type: true, isSystem: true } }),
    tx.ledgerEntry.groupBy({ by: ["accountId"], where: entryWhere(tenantId, range), _sum: { debit: true, credit: true } }),
  ]);
  const byId = new Map(sums.map((s) => [s.accountId, s._sum]));
  return accounts.map((a) => {
    const debit = byId.get(a.id)?.debit ?? ZERO;
    const credit = byId.get(a.id)?.credit ?? ZERO;
    return { ...a, debit: debit.toFixed(2), credit: credit.toFixed(2), balance: balanceOf(a.type, debit, credit).toFixed(2) };
  });
}

export async function trialBalance(tx: Tx, tenantId: string, range: Range) {
  const rows = (await accountBalances(tx, tenantId, range)).filter((r) => r.debit !== "0.00" || r.credit !== "0.00");
  const totalDebit = rows.reduce((s, r) => s.plus(r.debit), ZERO);
  const totalCredit = rows.reduce((s, r) => s.plus(r.credit), ZERO);
  return { rows, totalDebit: totalDebit.toFixed(2), totalCredit: totalCredit.toFixed(2), balanced: totalDebit.eq(totalCredit) };
}

export async function listJournals(tx: Tx, tenantId: string, query: ListQuery, filter: { sourceType?: JournalSource; sourceId?: string } & Range) {
  const where: Prisma.JournalWhereInput = {
    tenantId,
    ...(filter.sourceType ? { sourceType: filter.sourceType } : {}),
    ...(filter.sourceId ? { sourceId: filter.sourceId } : {}),
    ...(filter.propertyId ? { ledgerEntrysByJournal: { some: { propertyId: filter.propertyId } } } : {}),
    ...(filter.from || filter.to ? { postedAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lt: new Date(filter.to.getTime() + 86_400_000) } : {}) } } : {}),
    ...(query.search ? { description: { contains: query.search, mode: "insensitive" } } : {}),
  };
  const [total, rows] = await Promise.all([
    tx.journal.count({ where }),
    tx.journal.findMany({
      where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take,
      select: { id: true, sourceType: true, sourceId: true, description: true, postedAt: true, reversedByJournalId: true, ledgerEntrysByJournal: { select: { debit: true } } },
    }),
  ]);
  return {
    items: rows.map(({ ledgerEntrysByJournal, ...j }) => ({ ...j, amount: ledgerEntrysByJournal.reduce((s, e) => s.plus(e.debit), ZERO).toFixed(2), reversed: j.reversedByJournalId !== null })),
    meta: paginationMeta(query.page, query.pageSize, total),
  };
}

export async function getJournal(tx: Tx, tenantId: string, id: string) {
  const j = await tx.journal.findFirst({
    where: { id, tenantId },
    select: {
      id: true, sourceType: true, sourceId: true, description: true, postedAt: true, reversedByJournalId: true, createdBy: { select: { id: true, name: true } },
      ledgerEntrysByJournal: { orderBy: { createdAt: "asc" }, select: { id: true, debit: true, credit: true, account: { select: { id: true, code: true, name: true } }, property: { select: { id: true, name: true } } } },
    },
  });
  if (!j) throw new AppError(404, "ERR_JOURNAL_NOT_FOUND", "Not Found", "Journal not found.");
  const { ledgerEntrysByJournal, ...rest } = j;
  return { ...rest, entries: ledgerEntrysByJournal.map((e) => ({ ...e, debit: e.debit.toFixed(2), credit: e.credit.toFixed(2) })) };
}

/** এক account এর statement: লেনদেনের তালিকা + (ফিল্টারসহ) মোট ও ব্যালান্স। */
export async function accountStatement(tx: Tx, tenantId: string, accountId: string, query: ListQuery, range: Range) {
  const account = await tx.ledgerAccount.findFirst({ where: { id: accountId, tenantId }, select: { id: true, code: true, name: true, type: true } });
  if (!account) throw new AppError(404, "ERR_LEDGER_ACCOUNT_NOT_FOUND", "Not Found", "Ledger account not found.");
  const where = { ...entryWhere(tenantId, range), accountId };
  const [total, rows, sum] = await Promise.all([
    tx.ledgerEntry.count({ where }),
    tx.ledgerEntry.findMany({ where, orderBy: { createdAt: query.order }, skip: query.skip, take: query.take, select: { id: true, debit: true, credit: true, createdAt: true, journal: { select: { id: true, sourceType: true, sourceId: true, description: true, postedAt: true } }, property: { select: { id: true, name: true } } } }),
    tx.ledgerEntry.aggregate({ where, _sum: { debit: true, credit: true } }),
  ]);
  const debit = sum._sum.debit ?? ZERO;
  const credit = sum._sum.credit ?? ZERO;
  return {
    account,
    totals: { debit: debit.toFixed(2), credit: credit.toFixed(2), balance: balanceOf(account.type, debit, credit).toFixed(2) },
    items: rows.map((e) => ({ ...e, debit: e.debit.toFixed(2), credit: e.credit.toFixed(2) })),
    meta: paginationMeta(query.page, query.pageSize, total),
  };
}

// ------------------------------------------------------------------ business-event posting helpers

/**
 * Payment: Dr টাকা-আসা account (পদ্ধতি অনুযায়ী) / Cr Receivable (invoice এ বসা অংশ) + Cr Renter Advance (বাড়তি অংশ)।
 * `fromDeposit` হলে টাকা আসেনি — Security Deposits Held (দায়) থেকে receivable কাটে।
 */
export async function postPaymentJournal(
  tx: Tx,
  actor: LedgerActor,
  p: { paymentId: string; receiptNumber: string; method: PaymentMethod; propertyId: string | null; applied: Prisma.Decimal.Value; credit: Prisma.Decimal.Value; fromDeposit?: boolean },
) {
  const applied = money(p.applied);
  const credit = money(p.credit);
  return postJournal(tx, actor, {
    sourceType: "PAYMENT", sourceId: p.paymentId, description: `Payment ${p.receiptNumber}`,
    lines: [
      { account: p.fromDeposit ? "2100" : assetAccountFor(p.method), debit: applied.plus(credit), propertyId: p.propertyId },
      { account: "1100", credit: applied, propertyId: p.propertyId },
      { account: "2000", credit, propertyId: p.propertyId },
    ],
  });
}

/** Security deposit লেনদেন (ADJUSTED আলাদা — সেটা payment journal এ যায়)। */
export async function postDepositJournal(
  tx: Tx,
  actor: LedgerActor,
  t: { txnId: string; type: "RECEIVED" | "REFUNDED" | "FORFEITED"; amount: Prisma.Decimal.Value; method: PaymentMethod | null | undefined; propertyId: string | null },
) {
  const cash = assetAccountFor(t.method);
  const lines: JournalLine[] =
    t.type === "RECEIVED" ? [{ account: cash, debit: t.amount, propertyId: t.propertyId }, { account: "2100", credit: t.amount, propertyId: t.propertyId }]
    : t.type === "REFUNDED" ? [{ account: "2100", debit: t.amount, propertyId: t.propertyId }, { account: cash, credit: t.amount, propertyId: t.propertyId }]
    : [{ account: "2100", debit: t.amount, propertyId: t.propertyId }, { account: "4900", credit: t.amount, propertyId: t.propertyId }]; // বাজেয়াপ্ত = অন্যান্য আয়
  return postJournal(tx, actor, { sourceType: "DEPOSIT", sourceId: t.txnId, description: `Deposit ${t.type.toLowerCase()}`, lines });
}

/** Expense: Dr খরচের account (category অনুযায়ী) / Cr Cash in Hand (expense এ পদ্ধতি রাখা হয় না)। */
export async function postExpenseJournal(tx: Tx, actor: LedgerActor, e: { expenseId: string; categoryCode: string; amount: Prisma.Decimal.Value; propertyId: string | null }) {
  return postJournal(tx, actor, {
    sourceType: "EXPENSE", sourceId: e.expenseId, description: `Expense ${e.categoryCode}`,
    lines: [{ account: expenseAccountFor(e.categoryCode), debit: e.amount, propertyId: e.propertyId }, { account: "1000", credit: e.amount, propertyId: e.propertyId }],
  });
}
