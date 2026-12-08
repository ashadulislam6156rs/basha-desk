// Invoice service (Plan P2-11, P2-13, P2-14, P2-15)। সব ফাংশন বাইরে থেকে পাওয়া tenant transaction এ চলে।
//
//  - নম্বর: invoice_counters এ `INSERT … ON CONFLICT DO UPDATE … RETURNING` — row lock transaction শেষ
//    পর্যন্ত থাকে, rollback হলে counter ও ফেরে, তাই গ্যাপ-ফ্রি ও ডুপ্লিকেট-ফ্রি (P2-11)।
//  - অটো invoice: চুক্তি প্রতি advisory lock + "আগে আছে কি" চেক + DB partial unique index
//    (invoices_auto_once_per_period), তাই job দুবার/সমান্তরালে চললেও ডুপ্লিকেট নয় (P2-13)।
//  - Issue হওয়ার পর টাকা/মেয়াদ/line বদলানো DB trigger আটকায়; ভুল হলে VOID + নতুন invoice (P2-14)।
import { Prisma } from "@prisma/client";
import { incomeAccountFor, postJournal, reverseJournalsOf } from "../ledger/ledger.service.js";
import { AppError } from "../../common/app-error.js";
import { writeAudit, type SystemActor } from "../../common/audit.js";
import { type ListQuery, paginationMeta } from "../../common/list-query.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";
import { buildMonthlyInvoice, dueMonths, formatInvoiceNumber, roundMoney, ymd, type CalcInvoice } from "./invoice-calc.js";
import type { InvoiceListFilter, ManualInvoiceCreateInput, ManualInvoiceUpdateInput } from "./invoices.validation.js";

type Tx = Prisma.TransactionClient;
type Actor = TenantActor | SystemActor;
const D = Prisma.Decimal;

const OPEN = ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] as const;

const invoiceSelect = {
  id: true,
  number: true,
  status: true,
  source: true,
  propertyId: true,
  agreementId: true,
  renterId: true,
  periodStart: true,
  periodEnd: true,
  issueDate: true,
  dueDate: true,
  subtotal: true,
  total: true,
  paidAmount: true,
  currency: true,
  notes: true,
  voidReason: true,
  voidedAt: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  property: { select: { id: true, name: true } },
  renter: { select: { id: true, fullName: true, phone: true } },
  agreement: { select: { id: true, number: true } },
  invoiceLinesByInvoice: {
    orderBy: { sort: "asc" },
    select: { id: true, description: true, quantity: true, unitAmount: true, amount: true, sort: true, chargeType: { select: { id: true, code: true, nameEn: true, nameBn: true } } },
  },
} satisfies Prisma.InvoiceSelect;

type InvoiceRow = Prisma.InvoiceGetPayload<{ select: typeof invoiceSelect }>;

function present(i: InvoiceRow) {
  const { invoiceLinesByInvoice, ...rest } = i;
  return { ...rest, lines: invoiceLinesByInvoice, balanceDue: i.total.minus(i.paidAmount).toFixed(2) };
}

async function findScopedInvoice(tx: Tx, actor: TenantActor, invoiceId: string) {
  const inv = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId: actor.tenantId }, select: invoiceSelect });
  if (!inv || !canAccessProperty(actor.scope, inv.propertyId)) {
    throw new AppError(404, "ERR_INVOICE_NOT_FOUND", "Not Found", "Invoice not found.");
  }
  return inv;
}

const versionConflict = () => new AppError(409, "ERR_INVOICE_VERSION_CONFLICT", "Conflict", "Someone else changed this invoice. Reload and try again.");

// ------------------------------------------------------------------ number (P2-11)

/** গ্যাপ-ফ্রি ক্রমিক নম্বর (tenant + বছর)। একই transaction এ issue এর সাথে ডাকুন। */
export async function nextInvoiceNumber(tx: Tx, tenantId: string, year: number) {
  const [row] = await tx.$queryRaw<{ last_value: number }[]>`
    INSERT INTO invoice_counters (tenant_id, year, last_value)
    VALUES (${tenantId}::uuid, ${year}, 1)
    ON CONFLICT (tenant_id, year) DO UPDATE SET last_value = invoice_counters.last_value + 1
    RETURNING last_value`;
  return formatInvoiceNumber(year, Number(row.last_value));
}

const ledgerActor = (actor: { tenantId: string }) => ({ tenantId: actor.tenantId, ...("userId" in actor ? { userId: (actor as { userId: string }).userId } : {}) });

/** Issue এর journal: Dr Accounts Receivable (মোট) / Cr আয় (চার্জের ধরন অনুযায়ী; ছাড় আয় কমায়)। */
export async function postInvoiceIssuedJournal(tx: Tx, actor: Actor, invoiceId: string, number: string) {
  const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { propertyId: true, total: true, invoiceLinesByInvoice: { select: { amount: true, chargeType: { select: { category: true } } } } } });
  const income = new Map<string, Prisma.Decimal>();
  for (const l of inv.invoiceLinesByInvoice) {
    const code = incomeAccountFor(l.chargeType.category);
    income.set(code, (income.get(code) ?? new Prisma.Decimal(0)).plus(l.amount));
  }
  await postJournal(tx, ledgerActor(actor), {
    sourceType: "INVOICE_ISSUED", sourceId: invoiceId, description: `Invoice ${number}`,
    lines: [
      { account: "1100", debit: inv.total, propertyId: inv.propertyId },
      ...[...income].map(([account, amount]) => (amount.gte(0) ? { account, credit: amount, propertyId: inv.propertyId } : { account, debit: amount.abs(), propertyId: inv.propertyId })),
    ],
  });
}

/** DRAFT → ISSUED: নম্বর + issue তারিখ, renter কে SMS outbox এ। */
async function issue(tx: Tx, actor: Actor, invoiceId: string, version: number, issueDate: Date) {
  const inv = await tx.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    select: { tenantId: true, dueDate: true, total: true, renterId: true, renter: { select: { phone: true } } },
  });
  if (inv.dueDate < issueDate) {
    throw new AppError(422, "ERR_INVOICE_DUE_BEFORE_ISSUE", "Validation Error", "The due date is before the issue date.");
  }
  const number = await nextInvoiceNumber(tx, inv.tenantId, issueDate.getUTCFullYear());
  const written = await tx.invoice.updateMany({
    where: { id: invoiceId, status: "DRAFT", version },
    data: { status: "ISSUED", number, issueDate, version: { increment: 1 } },
  });
  if (written.count !== 1) throw versionConflict();
  // Outbox (একই transaction): notification worker পরে SMS পাঠাবে
  await tx.notificationOutbox.create({
    data: {
      tenantId: inv.tenantId,
      channel: "SMS",
      toAddress: inv.renter.phone,
      templateCode: "invoice.issued",
      payload: { invoiceId, number, total: inv.total.toFixed(2), dueDate: ymd(inv.dueDate) },
      relatedType: "invoice",
      relatedId: invoiceId,
    },
  });
  await postInvoiceIssuedJournal(tx, actor, invoiceId, number);
  await writeAudit(tx, actor, "invoice.issue", "invoice", invoiceId, { after: { number, total: inv.total.toFixed(2), issueDate: ymd(issueDate) } });
  return number;
}

// ------------------------------------------------------------------ auto generation (P2-12, P2-13)

/**
 * এক চলমান চুক্তির `today` পর্যন্ত বাকি মাসগুলোর invoice তৈরি ও issue। Idempotent।
 * ফেরত দেয় নতুন invoice গুলোর id।
 */
export async function generateForAgreement(tx: Tx, actor: Actor, agreementId: string, today: Date) {
  // একই চুক্তির জন্য দুটো সমান্তরাল generate একে অপরের জন্য অপেক্ষা করে
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`invoice_gen:${agreementId}`}, 0))`;
  // ENDED ও: শেষ মাসের পুরো-মাস invoice VOID করলে আনুপাতিক নতুনটা যেন হয় (dueMonths শেষ তারিখের পরে যায় না)
  const a = await tx.agreement.findFirst({
    where: { id: agreementId, tenantId: actor.tenantId, status: { in: ["ACTIVE", "ENDING", "ENDED"] } },
    select: {
      id: true,
      propertyId: true,
      renterId: true,
      startDate: true,
      endDate: true,
      billingDay: true,
      dueDays: true,
      agreementSpacesByAgreement: { select: { spaceId: true, rentAmount: true, fromDate: true, toDate: true, space: { select: { code: true } } } },
      agreementChargesByAgreement: {
        select: { chargeTypeId: true, amount: true, frequency: true, startDate: true, endDate: true, description: true, chargeType: { select: { nameEn: true } } },
      },
    },
  });
  if (!a) return [];

  const rent = await tx.chargeType.findFirst({ where: { tenantId: actor.tenantId, code: "RENT" }, select: { id: true } });
  if (!rent) throw new AppError(500, "ERR_RENT_CHARGE_TYPE_MISSING", "Internal Server Error", "The workspace has no RENT charge type.");

  const spaces = a.agreementSpacesByAgreement.map((s) => ({ spaceId: s.spaceId, code: s.space.code, rentAmount: s.rentAmount, fromDate: s.fromDate, toDate: s.toDate }));
  const charges = a.agreementChargesByAgreement.map((c) => ({
    chargeTypeId: c.chargeTypeId,
    name: c.chargeType.nameEn,
    amount: c.amount,
    frequency: c.frequency,
    startDate: c.startDate,
    endDate: c.endDate,
    description: c.description,
  }));

  const created: string[] = [];
  for (const month of dueMonths(a, today)) {
    const calc = buildMonthlyInvoice(month, a, spaces, charges, rent.id);
    if (!calc || calc.subtotal.lte(0)) continue;
    const exists = await tx.invoice.count({
      where: { tenantId: actor.tenantId, agreementId, source: "AUTO", periodStart: calc.periodStart, status: { not: "VOID" } },
    });
    if (exists) continue;
    const invoiceId = await insertInvoice(tx, actor, a, calc, "AUTO");
    await applyRentAdvanceCredits(tx, actor, agreementId, calc.periodStart, invoiceId);
    created.push(invoiceId);
  }
  return created;
}

/** নির্দিষ্ট মাসের booking advance auto invoice এলে invoice balance-এ লাগায়। */
export async function applyRentAdvanceCredits(tx: Tx, actor: Actor, agreementId: string, periodStart: Date, invoiceId: string) {
  await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${invoiceId}::uuid FOR UPDATE`;
  const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId: actor.tenantId }, select: { total: true, paidAmount: true, propertyId: true } });
  if (!invoice) return;
  const invoiceProperty = invoice.propertyId;
  const targetPeriodStart = new Date(Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth(), 1));
  const credits = await tx.paymentAllocation.findMany({
    where: { tenantId: actor.tenantId, agreementId, targetPeriodStart: { lte: targetPeriodStart }, kind: "CREDIT", reversedAt: null, payment: { status: "RECORDED" } },
    orderBy: { createdAt: "asc" },
    select: { id: true, paymentId: true, amount: true, createdAt: true },
  });
  let due = invoice.total.minus(invoice.paidAmount);
  for (const credit of credits) {
    if (due.lte(0)) break;
    const apply = Prisma.Decimal.min(due, credit.amount);
    if (apply.lte(0)) continue;
    await tx.paymentAllocation.create({ data: { tenantId: actor.tenantId, paymentId: credit.paymentId, invoiceId, agreementId, targetPeriodStart, amount: apply, kind: "INVOICE" } });
    // advance (দায়) থেকে receivable এ সরানো; payment বাতিল হলে এটিও উল্টে যায় (sourceId = payment)
    await postJournal(tx, ledgerActor(actor), { sourceType: "PAYMENT", sourceId: credit.paymentId, description: "Advance applied to invoice", lines: [{ account: "2000", debit: apply, propertyId: invoiceProperty }, { account: "1100", credit: apply, propertyId: invoiceProperty }] });
    const remaining = credit.amount.minus(apply);
    if (remaining.gt(0)) await tx.paymentAllocation.update({ where: { id: credit.id }, data: { amount: remaining } });
    else await tx.paymentAllocation.delete({ where: { id: credit.id } });
    due = due.minus(apply);
  }
  const applied = invoice.total.minus(invoice.paidAmount).minus(due);
  if (applied.gt(0)) {
    const paidAmount = invoice.paidAmount.plus(applied);
    await tx.invoice.update({ where: { id: invoiceId }, data: { paidAmount, status: paidAmount.gte(invoice.total) ? "PAID" : "PARTIALLY_PAID", version: { increment: 1 } } });
  }
}

async function insertInvoice(
  tx: Tx,
  actor: Actor,
  a: { id: string; propertyId: string; renterId: string },
  calc: CalcInvoice,
  source: "AUTO" | "MANUAL",
) {
  const inv = await tx.invoice.create({
    data: {
      tenantId: actor.tenantId,
      propertyId: a.propertyId,
      agreementId: a.id,
      renterId: a.renterId,
      source,
      periodStart: calc.periodStart,
      periodEnd: calc.periodEnd,
      dueDate: calc.dueDate,
      subtotal: calc.subtotal,
      total: calc.subtotal,
    },
    select: { id: true, version: true },
  });
  await tx.invoiceLine.createMany({
    data: calc.lines.map((l) => ({ tenantId: actor.tenantId, invoiceId: inv.id, ...l })),
  });
  await writeAudit(tx, actor, "invoice.create", "invoice", inv.id, {
    after: { source, agreementId: a.id, period: `${ymd(calc.periodStart)}..${ymd(calc.periodEnd)}`, total: calc.subtotal.toFixed(2) },
  });
  if (source === "AUTO") await issue(tx, actor, inv.id, inv.version, calc.issueDate);
  return inv.id;
}

/** কোন চুক্তিগুলো billing এর আওতায়: চলমান, আর গত ৬২ দিনে শেষ হওয়াগুলো (শেষ মাসের হিসাব)। */
export function billableAgreementsWhere(tenantId: string, today: Date): Prisma.AgreementWhereInput {
  return {
    tenantId,
    OR: [
      { status: { in: ["ACTIVE", "ENDING"] } },
      { status: "ENDED", endDate: { gte: new Date(today.getTime() - 62 * 86_400_000) } },
    ],
  };
}

/** মেয়াদ পার হওয়া বকেয়া invoice → OVERDUE (P2-15)। ফেরত: কয়টা বদলাল। */
export async function markOverdue(tx: Tx, tenantId: string, today: Date) {
  const res = await tx.invoice.updateMany({
    where: { tenantId, status: { in: ["ISSUED", "PARTIALLY_PAID"] }, dueDate: { lt: today } },
    data: { status: "OVERDUE", version: { increment: 1 } },
  });
  return res.count;
}

// ------------------------------------------------------------------ read

export async function listInvoices(tx: Tx, actor: TenantActor, query: ListQuery, filter: InvoiceListFilter) {
  if (filter.propertyId && !canAccessProperty(actor.scope, filter.propertyId)) {
    return { data: [], meta: paginationMeta(query.page, query.pageSize, 0) };
  }
  const scoped = scopedPropertyIds(actor.scope);
  const monthRange = filter.month
    ? (() => {
        const [y, m] = filter.month.split("-").map(Number);
        return { gte: new Date(Date.UTC(y, m - 1, 1)), lte: new Date(Date.UTC(y, m, 0)) };
      })()
    : undefined;
  const where: Prisma.InvoiceWhereInput = {
    tenantId: actor.tenantId,
    ...(filter.propertyId ? { propertyId: filter.propertyId } : scoped ? { propertyId: scoped } : {}),
    ...(filter.status === "unpaid" ? { status: { in: [...OPEN] } } : filter.status ? { status: filter.status } : {}),
    ...(filter.renterId ? { renterId: filter.renterId } : {}),
    ...(filter.agreementId ? { agreementId: filter.agreementId } : {}),
    ...(monthRange ? { periodStart: monthRange } : {}),
    ...(query.search
      ? {
          OR: [
            { number: { contains: query.search, mode: "insensitive" } },
            { renter: { fullName: { contains: query.search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.InvoiceOrderByWithRelationInput[];
  const [items, total, sums] = await Promise.all([
    tx.invoice.findMany({ where, select: invoiceSelect, orderBy, skip: query.skip, take: query.take }),
    tx.invoice.count({ where }),
    tx.invoice.aggregate({ where: { ...where, status: { notIn: ["VOID", "DRAFT"] } }, _sum: { total: true, paidAmount: true } }),
  ]);
  const billed = sums._sum.total ?? new D(0);
  const paid = sums._sum.paidAmount ?? new D(0);
  return {
    data: items.map(present),
    meta: paginationMeta(query.page, query.pageSize, total),
    totals: { billed: billed.toFixed(2), paid: paid.toFixed(2), due: billed.minus(paid).toFixed(2) },
  };
}

export async function getInvoice(tx: Tx, actor: TenantActor, invoiceId: string) {
  return present(await findScopedInvoice(tx, actor, invoiceId));
}

// ------------------------------------------------------------------ manual (P2-14)

async function runningAgreement(tx: Tx, actor: TenantActor, agreementId: string) {
  const a = await tx.agreement.findFirst({
    where: { id: agreementId, tenantId: actor.tenantId },
    select: { id: true, propertyId: true, renterId: true, status: true },
  });
  if (!a || !canAccessProperty(actor.scope, a.propertyId)) throw new AppError(404, "ERR_AGREEMENT_NOT_FOUND", "Not Found", "Agreement not found.");
  if (!["ACTIVE", "ENDING", "ENDED"].includes(a.status)) {
    throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", `Cannot invoice a ${a.status} agreement.`);
  }
  return a;
}

async function manualLines(tx: Tx, tenantId: string, lines: ManualInvoiceCreateInput["lines"]) {
  const typeIds = [...new Set(lines.map((l) => l.chargeTypeId))];
  const found = await tx.chargeType.count({ where: { tenantId, id: { in: typeIds } } });
  if (found !== typeIds.length) throw new AppError(422, "ERR_CHARGE_TYPE_INVALID", "Validation Error", "One or more charge types are invalid.");
  const rows = lines.map((l, sort) => {
    const quantity = new D(l.quantity);
    const unitAmount = new D(l.unitAmount);
    return { chargeTypeId: l.chargeTypeId, description: l.description, quantity, unitAmount, amount: roundMoney(quantity.times(unitAmount)), sort };
  });
  const subtotal = rows.reduce((s, r) => s.plus(r.amount), new D(0));
  if (subtotal.lt(0)) throw new AppError(422, "ERR_INVOICE_NEGATIVE", "Validation Error", "The invoice total cannot be negative.");
  return { rows, subtotal };
}

export async function createManualInvoice(tx: Tx, actor: TenantActor, input: ManualInvoiceCreateInput) {
  const a = await runningAgreement(tx, actor, input.agreementId);
  const { rows, subtotal } = await manualLines(tx, actor.tenantId, input.lines);
  const id = await insertInvoice(
    tx,
    actor,
    a,
    { periodStart: input.periodStart, periodEnd: input.periodEnd, issueDate: input.periodStart, dueDate: input.dueDate, lines: rows, subtotal },
    "MANUAL",
  );
  if (input.notes) await tx.invoice.update({ where: { id }, data: { notes: input.notes } });
  return getInvoice(tx, actor, id);
}

export async function updateDraftInvoice(tx: Tx, actor: TenantActor, invoiceId: string, input: ManualInvoiceUpdateInput) {
  const before = await findScopedInvoice(tx, actor, invoiceId);
  if (before.status !== "DRAFT") throw new AppError(409, "ERR_INVOICE_NOT_DRAFT", "Conflict", "Issued invoices cannot be edited. Void it and create a new one.");
  const periodStart = input.periodStart ?? before.periodStart;
  const periodEnd = input.periodEnd ?? before.periodEnd;
  if (periodEnd < periodStart) throw new AppError(422, "ERR_VALIDATION", "Validation Error", "periodEnd must be on or after periodStart.");

  const data: Prisma.InvoiceUncheckedUpdateManyInput = { version: { increment: 1 }, periodStart, periodEnd };
  if (input.dueDate) data.dueDate = input.dueDate;
  if (input.notes !== undefined) data.notes = input.notes;
  let lines: Awaited<ReturnType<typeof manualLines>> | null = null;
  if (input.lines) {
    lines = await manualLines(tx, actor.tenantId, input.lines);
    data.subtotal = lines.subtotal;
    data.total = lines.subtotal;
  }
  const written = await tx.invoice.updateMany({ where: { id: invoiceId, version: input.version, status: "DRAFT" }, data });
  if (written.count !== 1) throw versionConflict();
  if (lines) {
    await tx.invoiceLine.deleteMany({ where: { tenantId: actor.tenantId, invoiceId } });
    await tx.invoiceLine.createMany({ data: lines.rows.map((r) => ({ tenantId: actor.tenantId, invoiceId, ...r })) });
  }
  await writeAudit(tx, actor, "invoice.update", "invoice", invoiceId, {
    before: { total: before.total.toFixed(2) },
    after: { total: (lines?.subtotal ?? before.total).toFixed(2) },
  });
  return getInvoice(tx, actor, invoiceId);
}

export async function issueInvoice(tx: Tx, actor: TenantActor, invoiceId: string, version: number, today: Date) {
  const inv = await findScopedInvoice(tx, actor, invoiceId);
  if (inv.status !== "DRAFT") throw new AppError(409, "ERR_INVOICE_NOT_DRAFT", "Conflict", "This invoice is already issued.");
  await issue(tx, actor, invoiceId, version, today);
  await applyRentAdvanceCredits(tx, actor, inv.agreementId, inv.periodStart, invoiceId);
  return getInvoice(tx, actor, invoiceId);
}

export async function deleteDraftInvoice(tx: Tx, actor: TenantActor, invoiceId: string) {
  const inv = await findScopedInvoice(tx, actor, invoiceId);
  if (inv.status !== "DRAFT") throw new AppError(409, "ERR_INVOICE_NOT_DRAFT", "Conflict", "Issued invoices cannot be deleted. Void it instead.");
  await tx.invoiceLine.deleteMany({ where: { tenantId: actor.tenantId, invoiceId } });
  await tx.invoice.delete({ where: { id: invoiceId } });
  await writeAudit(tx, actor, "invoice.delete", "invoice", invoiceId, { before: { total: inv.total.toFixed(2) } });
}

/**
 * VOID (কারণ সহ)। পেমেন্ট বণ্টন থাকলে আগে সেটা ফেরত (reversal) দিতে হবে — Payment module।
 * অটো invoice VOID হলে পরের generate সেই মাসের invoice আবার বানায় (যেমন move-out এর পরে
 * আনুপাতিক নতুন invoice)।
 */
export async function voidInvoice(tx: Tx, actor: TenantActor, invoiceId: string, input: { version: number; reason: string }) {
  const inv = await findScopedInvoice(tx, actor, invoiceId);
  if (!OPEN.includes(inv.status as (typeof OPEN)[number])) {
    throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", `A ${inv.status} invoice cannot be voided.`);
  }
  if (inv.paidAmount.gt(0)) {
    throw new AppError(409, "ERR_INVOICE_HAS_PAYMENTS", "Conflict", `Reverse the ${inv.paidAmount.toFixed(2)} paid against this invoice first.`);
  }
  const written = await tx.invoice.updateMany({
    where: { id: invoiceId, version: input.version, status: inv.status },
    data: { status: "VOID", voidReason: input.reason, voidedAt: new Date(), voidedById: "system" in actor ? null : actor.userId, version: { increment: 1 } },
  });
  if (written.count !== 1) throw versionConflict();
  await reverseJournalsOf(tx, ledgerActor(actor), { sourceType: "INVOICE_ISSUED", sourceId: invoiceId }, "INVOICE_VOID", input.reason);
  await writeAudit(tx, actor, "invoice.void", "invoice", invoiceId, { before: { status: inv.status }, after: { status: "VOID", reason: input.reason } });
  return getInvoice(tx, actor, invoiceId);
}
