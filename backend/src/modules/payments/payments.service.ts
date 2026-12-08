import { randomUUID } from "node:crypto";
import { Prisma, type PaymentMethod } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { postPaymentJournal, reverseJournalsOf } from "../ledger/ledger.service.js";
import { paginationMeta, type ListQuery } from "../../common/list-query.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";

type Tx = Prisma.TransactionClient;

function periodDate(value: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) throw new AppError(422, "ERR_PAYMENT_PERIOD", "Validation Error", "Use YYYY-MM for the rent month.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new AppError(422, "ERR_PAYMENT_PERIOD", "Validation Error", "Invalid rent month.");
  return new Date(Date.UTC(year, month - 1, 1));
}

const monthKey = (date: Date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;

export async function recordRentAdvance(
  tx: Tx,
  actor: TenantActor,
  agreementId: string,
  input: { amount: number; targetMonth: string; method: PaymentMethod; reference?: string; paidAt?: Date; notes?: string },
) {
  const agreement = await tx.agreement.findFirst({
    where: { id: agreementId, tenantId: actor.tenantId },
    select: { id: true, number: true, status: true, renterId: true, propertyId: true, startDate: true, endDate: true, renter: { select: { fullName: true } }, property: { select: { name: true } } },
  });
  if (!agreement || !canAccessProperty(actor.scope, agreement.propertyId)) throw new AppError(404, "ERR_AGREEMENT_NOT_FOUND", "Not Found", "Agreement not found.");
  if (agreement.status !== "ACTIVE" && agreement.status !== "ENDING") throw new AppError(409, "ERR_AGREEMENT_NOT_RUNNING", "Conflict", "Activate the booking before recording rent advance.");
  const targetPeriodStart = periodDate(input.targetMonth);
  const firstMonth = new Date(Date.UTC(agreement.startDate.getUTCFullYear(), agreement.startDate.getUTCMonth(), 1));
  const lastMonth = agreement.endDate ? new Date(Date.UTC(agreement.endDate.getUTCFullYear(), agreement.endDate.getUTCMonth(), 1)) : null;
  if (targetPeriodStart < firstMonth || (lastMonth && targetPeriodStart > lastMonth)) {
    throw new AppError(422, "ERR_PAYMENT_PERIOD_OUTSIDE_AGREEMENT", "Validation Error", "Choose a rent month within the agreement term.");
  }
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`invoice_gen:${agreementId}`}, 0))`;

  const paidAt = input.paidAt ?? new Date();
  const receiptNumber = `RCP-${paidAt.toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
  const payment = await tx.payment.create({
    data: {
      tenantId: actor.tenantId,
      propertyId: agreement.propertyId,
      renterId: agreement.renterId,
      receiptNumber,
      amount: input.amount,
      method: input.method,
      reference: input.reference?.trim() || null,
      paidAt,
      recordedById: actor.userId,
      idempotencyKey: randomUUID(),
      notes: [input.notes?.trim(), `Rent advance for ${monthKey(targetPeriodStart)} · ${agreement.number}`].filter(Boolean).join(" | ") || null,
    },
  });

  const targetPeriodEnd = new Date(Date.UTC(targetPeriodStart.getUTCFullYear(), targetPeriodStart.getUTCMonth() + 1, 1));
  let invoice = await tx.invoice.findFirst({ where: { tenantId: actor.tenantId, agreementId, periodStart: { gte: targetPeriodStart, lt: targetPeriodEnd }, status: { not: "VOID" } }, select: { id: true, total: true, paidAmount: true, status: true } });
  if (invoice) {
    await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${invoice.id}::uuid FOR UPDATE`;
    invoice = await tx.invoice.findUnique({ where: { id: invoice.id }, select: { id: true, total: true, paidAmount: true, status: true } });
  }
  let applied = new Prisma.Decimal(0);
  if (invoice && ["ISSUED", "PARTIALLY_PAID", "OVERDUE", "PAID"].includes(invoice.status)) {
    applied = Prisma.Decimal.min(new Prisma.Decimal(input.amount), Prisma.Decimal.max(new Prisma.Decimal(0), invoice.total.minus(invoice.paidAmount)));
    if (applied.gt(0)) {
      await tx.paymentAllocation.create({ data: { tenantId: actor.tenantId, paymentId: payment.id, invoiceId: invoice.id, agreementId, targetPeriodStart, amount: applied, kind: "INVOICE" } });
      const paidAmount = invoice.paidAmount.plus(applied);
      await tx.invoice.update({ where: { id: invoice.id }, data: { paidAmount, status: paidAmount.gte(invoice.total) ? "PAID" : "PARTIALLY_PAID", version: { increment: 1 } } });
    }
  }
  const credit = new Prisma.Decimal(input.amount).minus(applied);
  if (credit.gt(0)) await tx.paymentAllocation.create({ data: { tenantId: actor.tenantId, paymentId: payment.id, agreementId, targetPeriodStart, amount: credit, kind: "CREDIT" } });
  await postPaymentJournal(tx, actor, { paymentId: payment.id, receiptNumber, method: input.method, propertyId: agreement.propertyId, applied, credit });
  await writeAudit(tx, actor, "payment.record", "payment", payment.id, { after: { receiptNumber, agreementId, targetMonth: monthKey(targetPeriodStart), amount: input.amount, method: input.method, applied: applied.toFixed(2), credit: credit.toFixed(2) } });
  return { id: payment.id, receiptNumber, amount: payment.amount.toFixed(2), method: payment.method, reference: payment.reference, paidAt: payment.paidAt, targetMonth: monthKey(targetPeriodStart), applied: applied.toFixed(2), credit: credit.toFixed(2), renter: agreement.renter, property: agreement.property, agreement: { id: agreement.id, number: agreement.number } };
}

export async function listRentAdvances(tx: Tx, actor: TenantActor, agreementId: string) {
  const agreement = await tx.agreement.findFirst({ where: { id: agreementId, tenantId: actor.tenantId }, select: { id: true, propertyId: true } });
  if (!agreement || !canAccessProperty(actor.scope, agreement.propertyId)) throw new AppError(404, "ERR_AGREEMENT_NOT_FOUND", "Not Found", "Agreement not found.");
  const rows = await tx.paymentAllocation.findMany({
    where: { tenantId: actor.tenantId, agreementId, kind: { in: ["CREDIT", "INVOICE"] }, reversedAt: null },
    orderBy: { createdAt: "asc" },
    select: { agreementId: true, targetPeriodStart: true, kind: true, amount: true, payment: { select: { id: true, receiptNumber: true, amount: true, method: true, reference: true, paidAt: true, status: true, renter: { select: { fullName: true } }, property: { select: { name: true } } }, }, invoice: { select: { number: true } } },
  });
  const grouped = new Map<string, { payment: (typeof rows)[number]["payment"]; targetMonth: string; applied: Prisma.Decimal; credit: Prisma.Decimal; invoiceNumbers: string[] }>();
  for (const row of rows) {
    if (row.payment.status !== "RECORDED") continue;
    const key = `${row.payment.id}:${row.targetPeriodStart?.toISOString() ?? ""}`;
    const value = grouped.get(key) ?? { payment: row.payment, targetMonth: row.targetPeriodStart ? monthKey(row.targetPeriodStart) : "", applied: new Prisma.Decimal(0), credit: new Prisma.Decimal(0), invoiceNumbers: [] };
    if (row.kind === "INVOICE") {
      value.applied = value.applied.plus(row.amount);
      if (row.invoice?.number && !value.invoiceNumbers.includes(row.invoice.number)) value.invoiceNumbers.push(row.invoice.number);
    } else value.credit = value.credit.plus(row.amount);
    grouped.set(key, value);
  }
  return [...grouped.values()].map(({ payment, targetMonth, applied, credit, invoiceNumbers }) => ({
    id: payment.id,
    receiptNumber: payment.receiptNumber,
    amount: payment.amount.toFixed(2),
    method: payment.method,
    reference: payment.reference,
    paidAt: payment.paidAt,
    targetMonth,
    applied: applied.toFixed(2),
    credit: credit.toFixed(2),
    invoiceNumbers,
    renter: payment.renter,
    property: payment.property,
  }));
}

// ------------------------------------------------------------------ payments API (list / receipt / record / void)

const D = Prisma.Decimal;
const OPEN_INVOICE = ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] as const;

const paymentSelect = {
  id: true, receiptNumber: true, status: true, amount: true, currency: true, gatewayTxnId: true, method: true, reference: true, paidAt: true, notes: true,
  voidReason: true, voidedAt: true, createdAt: true, propertyId: true,
  renter: { select: { id: true, fullName: true } },
  property: { select: { id: true, name: true } },
  recordedBy: { select: { id: true, name: true } },
  paymentAllocationsByPayment: {
    orderBy: { createdAt: "asc" as const },
    select: { id: true, kind: true, amount: true, targetPeriodStart: true, reversedAt: true, agreement: { select: { id: true, number: true } }, invoice: { select: { id: true, number: true } } },
  },
} satisfies Prisma.PaymentSelect;

type PaymentRow = Prisma.PaymentGetPayload<{ select: typeof paymentSelect }>;

function presentPayment(p: PaymentRow) {
  const { paymentAllocationsByPayment, ...rest } = p;
  return {
    ...rest,
    amount: p.amount.toFixed(2),
    allocations: paymentAllocationsByPayment.map((a) => ({ ...a, amount: a.amount.toFixed(2), targetMonth: a.targetPeriodStart ? monthKey(a.targetPeriodStart) : null })),
  };
}

export type PaymentListFilter = { renterId?: string; propertyId?: string; method?: PaymentMethod; status?: "RECORDED" | "VOID"; from?: Date; to?: Date };

export async function listPayments(tx: Tx, actor: TenantActor, query: ListQuery, filter: PaymentListFilter) {
  const scoped = scopedPropertyIds(actor.scope);
  const where: Prisma.PaymentWhereInput = {
    tenantId: actor.tenantId,
    ...(scoped ? { propertyId: scoped } : {}),
    ...(filter.renterId ? { renterId: filter.renterId } : {}),
    ...(filter.propertyId ? { propertyId: filter.propertyId } : {}),
    ...(filter.method ? { method: filter.method } : {}),
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.from || filter.to ? { paidAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lt: new Date(filter.to.getTime() + 86_400_000) } : {}) } } : {}),
    ...(query.search ? { OR: [{ receiptNumber: { contains: query.search, mode: "insensitive" } }, { reference: { contains: query.search, mode: "insensitive" } }, { renter: { fullName: { contains: query.search, mode: "insensitive" } } }] } : {}),
  };
  const [total, rows, sum] = await Promise.all([
    tx.payment.count({ where }),
    tx.payment.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take, select: paymentSelect }),
    tx.payment.aggregate({ where: { ...where, status: "RECORDED" }, _sum: { amount: true } }),
  ]);
  return { items: rows.map(presentPayment), meta: { ...paginationMeta(query.page, query.pageSize, total), totalRecorded: (sum._sum.amount ?? new D(0)).toFixed(2) } };
}

async function findScopedPayment(tx: Tx, actor: TenantActor, id: string) {
  const payment = await tx.payment.findFirst({ where: { id, tenantId: actor.tenantId }, select: paymentSelect });
  if (!payment || (payment.propertyId && !canAccessProperty(actor.scope, payment.propertyId))) throw new AppError(404, "ERR_PAYMENT_NOT_FOUND", "Not Found", "Payment not found.");
  return payment;
}

export async function getPayment(tx: Tx, actor: TenantActor, id: string) {
  return presentPayment(await findScopedPayment(tx, actor, id));
}

export type RecordPaymentInput = { agreementId: string; amount: number; method: PaymentMethod; invoiceId?: string; reference?: string; paidAt?: Date; notes?: string; idempotencyKey?: string };

/**
 * Agreement এর বিপরীতে payment: invoiceId দিলে শুধু সেটিতে, না দিলে পুরনো due invoice থেকে (FIFO) বসে;
 * বাড়তি অংশ CREDIT হিসেবে থাকে।
 */
export async function recordPayment(tx: Tx, actor: TenantActor, input: RecordPaymentInput) {
  if (input.idempotencyKey) {
    const existing = await tx.payment.findFirst({ where: { tenantId: actor.tenantId, idempotencyKey: input.idempotencyKey }, select: { id: true } });
    if (existing) return getPayment(tx, actor, existing.id);
  }
  const agreement = await tx.agreement.findFirst({ where: { id: input.agreementId, tenantId: actor.tenantId }, select: { id: true, number: true, status: true, renterId: true, propertyId: true } });
  if (!agreement || !canAccessProperty(actor.scope, agreement.propertyId)) throw new AppError(404, "ERR_AGREEMENT_NOT_FOUND", "Not Found", "Agreement not found.");
  if (!["ACTIVE", "ENDING", "ENDED"].includes(agreement.status)) throw new AppError(409, "ERR_AGREEMENT_NOT_RUNNING", "Conflict", `Cannot take a payment on a ${agreement.status} agreement.`);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`invoice_gen:${agreement.id}`}, 0))`;

  const open = await tx.invoice.findMany({
    where: { tenantId: actor.tenantId, agreementId: agreement.id, status: { in: [...OPEN_INVOICE] }, ...(input.invoiceId ? { id: input.invoiceId } : {}) },
    orderBy: [{ dueDate: "asc" }, { periodStart: "asc" }],
    select: { id: true, total: true, paidAmount: true, periodStart: true },
  });
  if (input.invoiceId && open.length === 0) throw new AppError(409, "ERR_INVOICE_NOT_PAYABLE", "Conflict", "This invoice is not open for payment.");

  const paidAt = input.paidAt ?? new Date();
  const receiptNumber = `RCP-${paidAt.toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
  const payment = await tx.payment.create({
    data: {
      tenantId: actor.tenantId, propertyId: agreement.propertyId, renterId: agreement.renterId, receiptNumber, amount: input.amount, method: input.method,
      reference: input.reference?.trim() || null, paidAt, recordedById: actor.userId, idempotencyKey: input.idempotencyKey ?? randomUUID(), notes: input.notes?.trim() || null,
    },
    select: { id: true },
  });

  let remaining = new D(input.amount);
  for (const row of open) {
    if (remaining.lte(0)) break;
    await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${row.id}::uuid FOR UPDATE`;
    const fresh = await tx.invoice.findUniqueOrThrow({ where: { id: row.id }, select: { total: true, paidAmount: true } });
    const applied = D.min(remaining, D.max(new D(0), fresh.total.minus(fresh.paidAmount)));
    if (applied.lte(0)) continue;
    await tx.paymentAllocation.create({ data: { tenantId: actor.tenantId, paymentId: payment.id, invoiceId: row.id, agreementId: agreement.id, targetPeriodStart: row.periodStart, amount: applied, kind: "INVOICE" } });
    const paidAmount = fresh.paidAmount.plus(applied);
    await tx.invoice.update({ where: { id: row.id }, data: { paidAmount, status: paidAmount.gte(fresh.total) ? "PAID" : "PARTIALLY_PAID", version: { increment: 1 } } });
    remaining = remaining.minus(applied);
  }
  if (remaining.gt(0)) await tx.paymentAllocation.create({ data: { tenantId: actor.tenantId, paymentId: payment.id, agreementId: agreement.id, amount: remaining, kind: "CREDIT" } });
  await postPaymentJournal(tx, actor, { paymentId: payment.id, receiptNumber, method: input.method, propertyId: agreement.propertyId, applied: new D(input.amount).minus(remaining), credit: remaining });

  await writeAudit(tx, actor, "payment.record", "payment", payment.id, { after: { receiptNumber, agreementId: agreement.id, amount: input.amount, method: input.method, credit: remaining.toFixed(2) } });
  return getPayment(tx, actor, payment.id);
}

/** Payment বাতিল: allocation গুলো reverse হয়, invoice এর paidAmount/status ফেরত আসে। */
export async function voidPayment(tx: Tx, actor: TenantActor, id: string, input: { reason: string }, today: Date) {
  const payment = await findScopedPayment(tx, actor, id);
  if (payment.status === "VOID") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "This payment is already void.");
  const now = new Date();
  for (const a of payment.paymentAllocationsByPayment) {
    if (a.reversedAt) continue;
    if (a.kind === "INVOICE" && a.invoice) {
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${a.invoice.id}::uuid FOR UPDATE`;
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id: a.invoice.id }, select: { paidAmount: true, dueDate: true, status: true } });
      const paidAmount = D.max(new D(0), inv.paidAmount.minus(a.amount));
      if (inv.status !== "VOID") {
        const status = paidAmount.gt(0) ? "PARTIALLY_PAID" : inv.dueDate < today ? "OVERDUE" : "ISSUED";
        await tx.invoice.update({ where: { id: a.invoice.id }, data: { paidAmount, status, version: { increment: 1 } } });
      }
    }
    await tx.paymentAllocation.update({ where: { id: a.id }, data: { reversedAt: now } });
  }
  if (payment.gatewayTxnId?.startsWith("deposit:")) {
    // Deposit adjustment বাতিল: ব্যালান্স ফেরত (append-only, তাই নতুন RECEIVED লেনদেন)
    const original = await tx.depositTransaction.findFirst({ where: { id: payment.gatewayTxnId.slice(8), tenantId: actor.tenantId }, select: { depositId: true, amount: true } });
    if (original) {
      await tx.deposit.update({ where: { id: original.depositId }, data: { balance: { increment: original.amount } } });
      await tx.depositTransaction.create({ data: { tenantId: actor.tenantId, depositId: original.depositId, type: "RECEIVED", amount: original.amount, reason: `Reversal of adjustment (payment ${payment.receiptNumber} voided)`, createdById: actor.userId } });
    }
  }
  await reverseJournalsOf(tx, actor, { sourceType: "PAYMENT", sourceId: id }, "PAYMENT_VOID", input.reason);
  await tx.payment.update({ where: { id }, data: { status: "VOID", voidReason: input.reason, voidedAt: now, voidedById: actor.userId } });
  await writeAudit(tx, actor, "payment.void", "payment", id, { before: { status: "RECORDED" }, after: { status: "VOID", reason: input.reason } });
  return getPayment(tx, actor, id);
}
