import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { postPaymentJournal } from "../ledger/ledger.service.js";
import { paginationMeta, type ListQuery } from "../../common/list-query.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";

type Tx = Prisma.TransactionClient;
const D = Prisma.Decimal;

const depositSelect = {
  id: true, balance: true, agreementId: true,
  renter: { select: { id: true, fullName: true } },
  agreement: { select: { id: true, number: true, status: true, propertyId: true, securityDeposit: true, property: { select: { id: true, name: true } } } },
} satisfies Prisma.DepositSelect;

type DepositRow = Prisma.DepositGetPayload<{ select: typeof depositSelect }>;

const present = (d: DepositRow) => ({
  id: d.id,
  agreementId: d.agreementId,
  agreementNumber: d.agreement.number,
  agreementStatus: d.agreement.status,
  agreed: d.agreement.securityDeposit.toFixed(2),
  balance: d.balance.toFixed(2),
  renter: d.renter,
  property: d.agreement.property,
});

export async function listDeposits(
  tx: Tx,
  actor: TenantActor,
  query: ListQuery,
  filter: { propertyId?: string; renterId?: string; held?: boolean },
) {
  const scoped = scopedPropertyIds(actor.scope);
  const propertyFilter = filter.propertyId ?? undefined;
  const where: Prisma.DepositWhereInput = {
    tenantId: actor.tenantId,
    ...(filter.renterId ? { renterId: filter.renterId } : {}),
    ...(filter.held === true ? { balance: { gt: 0 } } : filter.held === false ? { balance: { equals: 0 } } : {}),
    agreement: {
      ...(scoped ? { propertyId: scoped } : {}),
      ...(propertyFilter ? { propertyId: propertyFilter } : {}),
    },
    ...(query.search ? { OR: [{ renter: { fullName: { contains: query.search, mode: "insensitive" } } }, { agreement: { number: { contains: query.search, mode: "insensitive" } } }] } : {}),
  };
  const orderBy: Prisma.DepositOrderByWithRelationInput = query.sort === "agreementNumber" ? { agreement: { number: query.order } } : { balance: query.order };
  const [total, rows, held] = await Promise.all([
    tx.deposit.count({ where }),
    tx.deposit.findMany({ where, orderBy, skip: query.skip, take: query.take, select: depositSelect }),
    tx.deposit.aggregate({ where, _sum: { balance: true } }),
  ]);
  return { items: rows.map(present), meta: { ...paginationMeta(query.page, query.pageSize, total), totalHeld: (held._sum.balance ?? new D(0)).toFixed(2) } };
}

async function findScopedDeposit(tx: Tx, actor: TenantActor, id: string) {
  const d = await tx.deposit.findFirst({ where: { id, tenantId: actor.tenantId }, select: depositSelect });
  if (!d || !canAccessProperty(actor.scope, d.agreement.propertyId)) throw new AppError(404, "ERR_DEPOSIT_NOT_FOUND", "Not Found", "Deposit not found.");
  return d;
}

export async function getDepositById(tx: Tx, actor: TenantActor, id: string) {
  const d = await findScopedDeposit(tx, actor, id);
  const transactions = await tx.depositTransaction.findMany({
    where: { tenantId: actor.tenantId, depositId: id },
    orderBy: { createdAt: "asc" },
    select: { id: true, type: true, amount: true, method: true, reference: true, reason: true, createdAt: true, relatedInvoice: { select: { id: true, number: true } }, createdBy: { select: { id: true, name: true } } },
  });
  return { ...present(d), transactions: transactions.map((t) => ({ ...t, amount: t.amount.toFixed(2) })) };
}

/**
 * Deposit থেকে বকেয়া invoice এ সমন্বয় (ADJUSTED): ব্যালান্স কমে, invoice এ paid বাড়ে।
 * Invoice এ paid বসাতে একটি Payment (method OTHER) + allocation বানানো হয়, যাতে হিসাব এক জায়গায় থাকে;
 * payment এর gatewayTxnId = "deposit:<txnId>" — বাতিল করলে ব্যালান্স ফেরত আসে (voidPayment দেখুন)।
 */
export async function adjustDepositToInvoice(tx: Tx, actor: TenantActor, depositId: string, input: { invoiceId: string; amount: number; reason?: string }) {
  const deposit = await findScopedDeposit(tx, actor, depositId);
  await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${input.invoiceId}::uuid FOR UPDATE`;
  const invoice = await tx.invoice.findFirst({
    where: { id: input.invoiceId, tenantId: actor.tenantId, agreementId: deposit.agreementId },
    select: { id: true, number: true, status: true, total: true, paidAmount: true, propertyId: true, periodStart: true },
  });
  if (!invoice || !canAccessProperty(actor.scope, invoice.propertyId)) throw new AppError(404, "ERR_INVOICE_NOT_FOUND", "Not Found", "Invoice not found for this agreement.");
  if (!["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(invoice.status)) throw new AppError(409, "ERR_INVOICE_NOT_PAYABLE", "Conflict", "This invoice is not open for payment.");
  const due = invoice.total.minus(invoice.paidAmount);
  const amount = new D(input.amount);
  if (amount.gt(due)) throw new AppError(422, "ERR_ADJUST_EXCEEDS_DUE", "Validation Error", `The invoice only has ${due.toFixed(2)} due.`);

  const taken = await tx.deposit.updateMany({ where: { id: depositId, balance: { gte: input.amount } }, data: { balance: { decrement: input.amount } } });
  if (taken.count !== 1) throw new AppError(409, "ERR_DEPOSIT_INSUFFICIENT", "Conflict", "The deposit balance is lower than this amount.");
  const txn = await tx.depositTransaction.create({
    data: { tenantId: actor.tenantId, depositId, type: "ADJUSTED", amount: input.amount, reason: input.reason ?? null, relatedInvoiceId: invoice.id, createdById: actor.userId },
    select: { id: true },
  });

  const now = new Date();
  const receiptNumber = `RCP-${now.toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
  const payment = await tx.payment.create({
    data: {
      tenantId: actor.tenantId, propertyId: invoice.propertyId, renterId: deposit.renter.id, receiptNumber, amount: input.amount, method: "OTHER",
      reference: `Deposit adjustment · ${deposit.agreement.number}`, paidAt: now, recordedById: actor.userId, idempotencyKey: randomUUID(),
      gatewayTxnId: `deposit:${txn.id}`, notes: input.reason ?? null,
    },
    select: { id: true },
  });
  await tx.paymentAllocation.create({ data: { tenantId: actor.tenantId, paymentId: payment.id, invoiceId: invoice.id, agreementId: deposit.agreementId, targetPeriodStart: invoice.periodStart, amount, kind: "INVOICE" } });
  const paidAmount = invoice.paidAmount.plus(amount);
  await tx.invoice.update({ where: { id: invoice.id }, data: { paidAmount, status: paidAmount.gte(invoice.total) ? "PAID" : "PARTIALLY_PAID", version: { increment: 1 } } });

  await postPaymentJournal(tx, actor, { paymentId: payment.id, receiptNumber, method: "OTHER", propertyId: invoice.propertyId, applied: amount, credit: 0, fromDeposit: true });
  await writeAudit(tx, actor, "deposit.adjusted", "deposit", depositId, { after: { transactionId: txn.id, invoiceId: invoice.id, invoiceNumber: invoice.number, amount: String(input.amount), paymentId: payment.id } });
  return getDepositById(tx, actor, depositId);
}
