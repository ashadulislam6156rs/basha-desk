// Billing jobs (AppFlow §7):
//   generate-monthly-invoices — প্রতিদিন ০২:০০ ঢাকা: চলমান চুক্তির বাকি মাসের invoice (idempotent)
//   mark-overdue              — প্রতিদিন ০১:০০ ঢাকা: মেয়াদ পার বকেয়া invoice → OVERDUE
// প্রতিটি চুক্তি/tenant আলাদা transaction এ: একটার ব্যর্থতা বাকিদের আটকায় না, ব্যর্থগুলো ফলাফলে আসে।
import type { Prisma } from "@prisma/client";
import { systemActor } from "../common/audit.js";
import { prisma } from "../db/prisma.js";
import { todayIn } from "../modules/billing/invoice-calc.js";
import { billableAgreementsWhere, generateForAgreement, markOverdue } from "../modules/billing/invoices.service.js";

const tenantTx = <T>(tenantId: string, work: (tx: Prisma.TransactionClient) => Promise<T>) =>
  prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return work(tx);
    },
    { timeout: 60_000, maxWait: 10_000 },
  );

export async function generateMonthlyInvoices(now = new Date()) {
  const tenants = await prisma.tenant.findMany({ where: { status: "READY" }, select: { id: true, timezone: true } });
  const result = { tenants: tenants.length, agreements: 0, created: 0, failed: [] as { tenantId: string; agreementId?: string; error: string }[] };

  for (const t of tenants) {
    const today = todayIn(t.timezone, now);
    let agreementIds: string[];
    try {
      agreementIds = await tenantTx(t.id, async (tx) =>
        (await tx.agreement.findMany({ where: billableAgreementsWhere(t.id, today), select: { id: true } })).map((a) => a.id),
      );
    } catch (error) {
      result.failed.push({ tenantId: t.id, error: error instanceof Error ? error.message : String(error) });
      continue;
    }
    for (const agreementId of agreementIds) {
      result.agreements += 1;
      try {
        const created = await tenantTx(t.id, (tx) => generateForAgreement(tx, systemActor(t.id, "job:generate-monthly-invoices"), agreementId, today));
        result.created += created.length;
      } catch (error) {
        result.failed.push({ tenantId: t.id, agreementId, error: error instanceof Error ? error.message : String(error) });
      }
    }
  }
  return result;
}

export async function markOverdueInvoices(now = new Date()) {
  const tenants = await prisma.tenant.findMany({ where: { status: "READY" }, select: { id: true, timezone: true } });
  const result = { tenants: tenants.length, marked: 0, failed: [] as { tenantId: string; error: string }[] };
  for (const t of tenants) {
    try {
      result.marked += await tenantTx(t.id, (tx) => markOverdue(tx, t.id, todayIn(t.timezone, now)));
    } catch (error) {
      result.failed.push({ tenantId: t.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}
