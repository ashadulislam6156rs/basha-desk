// Job: backfill-ledger — ledger চালুর আগের (journal-হীন) invoice/payment/deposit/expense এর journal লেখে।
// Idempotent: যার journal আছে তাকে ছোঁয়া হয় না। বাতিল (VOID) হওয়াগুলো বাদ — তাদের নিট প্রভাব শূন্য।
// ব্যবহার: npm run job -- backfill-ledger
import { Prisma } from "@prisma/client";
import { systemActor } from "../common/audit.js";
import { prisma } from "../db/prisma.js";
import { postInvoiceIssuedJournal } from "../modules/billing/invoices.service.js";
import { postDepositJournal, postExpenseJournal, postPaymentJournal } from "../modules/ledger/ledger.service.js";

type Tx = Prisma.TransactionClient;

const tenantTx = <T>(tenantId: string, work: (tx: Tx) => Promise<T>) =>
  prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return work(tx);
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

const journaled = async (tx: Tx, tenantId: string, sourceType: "INVOICE_ISSUED" | "PAYMENT" | "DEPOSIT" | "EXPENSE") =>
  new Set((await tx.journal.findMany({ where: { tenantId, sourceType }, select: { sourceId: true } })).map((j) => j.sourceId));

async function backfillTenant(tx: Tx, tenantId: string) {
  const actor = { tenantId };
  const counts = { invoices: 0, payments: 0, deposits: 0, expenses: 0 };

  const doneInvoices = await journaled(tx, tenantId, "INVOICE_ISSUED");
  const invoices = await tx.invoice.findMany({ where: { tenantId, status: { in: ["ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE"] } }, select: { id: true, number: true } });
  for (const inv of invoices) {
    if (doneInvoices.has(inv.id)) continue;
    await postInvoiceIssuedJournal(tx, systemActor(tenantId, "job:backfill-ledger"), inv.id, inv.number ?? "");
    counts.invoices += 1;
  }

  const donePayments = await journaled(tx, tenantId, "PAYMENT");
  const payments = await tx.payment.findMany({
    where: { tenantId, status: "RECORDED" },
    select: { id: true, receiptNumber: true, method: true, propertyId: true, gatewayTxnId: true, paymentAllocationsByPayment: { where: { reversedAt: null }, select: { kind: true, amount: true } } },
  });
  for (const p of payments) {
    if (donePayments.has(p.id)) continue;
    const sum = (kind: "INVOICE" | "CREDIT") => p.paymentAllocationsByPayment.filter((a) => a.kind === kind).reduce((s, a) => s.plus(a.amount), new Prisma.Decimal(0));
    await postPaymentJournal(tx, actor, { paymentId: p.id, receiptNumber: p.receiptNumber, method: p.method, propertyId: p.propertyId, applied: sum("INVOICE"), credit: sum("CREDIT"), fromDeposit: p.gatewayTxnId?.startsWith("deposit:") ?? false });
    counts.payments += 1;
  }

  const doneDeposits = await journaled(tx, tenantId, "DEPOSIT");
  const txns = await tx.depositTransaction.findMany({
    where: { tenantId, type: { in: ["RECEIVED", "REFUNDED", "FORFEITED"] } },
    select: { id: true, type: true, amount: true, method: true, reason: true, deposit: { select: { agreement: { select: { propertyId: true } } } } },
  });
  for (const t of txns) {
    // ADJUSTED payment journal এ যায়; তার reversal-RECEIVED লেনদেন আলাদা journal পায় না (বাতিল payment বাদ)
    if (doneDeposits.has(t.id) || t.reason?.startsWith("Reversal of adjustment")) continue;
    await postDepositJournal(tx, actor, { txnId: t.id, type: t.type as "RECEIVED" | "REFUNDED" | "FORFEITED", amount: t.amount, method: t.method, propertyId: t.deposit.agreement.propertyId });
    counts.deposits += 1;
  }

  const doneExpenses = await journaled(tx, tenantId, "EXPENSE");
  const expenses = await tx.expense.findMany({ where: { tenantId, status: "RECORDED" }, select: { id: true, amount: true, propertyId: true, category: { select: { code: true } } } });
  for (const e of expenses) {
    if (doneExpenses.has(e.id)) continue;
    await postExpenseJournal(tx, actor, { expenseId: e.id, categoryCode: e.category.code, amount: e.amount, propertyId: e.propertyId });
    counts.expenses += 1;
  }
  return counts;
}

export async function backfillLedger() {
  const tenants = await prisma.tenant.findMany({ where: { status: "READY" }, select: { id: true } });
  const result = { tenants: tenants.length, invoices: 0, payments: 0, deposits: 0, expenses: 0, failed: [] as { tenantId: string; error: string }[] };
  for (const t of tenants) {
    try {
      const c = await tenantTx(t.id, (tx) => backfillTenant(tx, t.id)); // এক tenant = এক transaction (আংশিক লেখা থাকে না)
      result.invoices += c.invoices;
      result.payments += c.payments;
      result.deposits += c.deposits;
      result.expenses += c.expenses;
    } catch (error) {
      result.failed.push({ tenantId: t.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}
