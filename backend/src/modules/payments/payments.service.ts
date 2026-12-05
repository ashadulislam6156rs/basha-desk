import { randomUUID } from "node:crypto";
import { Prisma, type PaymentMethod } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { canAccessProperty, type TenantActor } from "../../common/tenant-actor.js";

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
