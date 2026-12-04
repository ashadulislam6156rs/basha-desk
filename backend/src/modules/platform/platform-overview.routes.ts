import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { countTenantUsage } from "../platform-billing/entitlement.service.js";

export const platformOverviewRouter = Router();
const LIVE = ["TRIALING", "ACTIVE", "PAST_DUE"] as const;

platformOverviewRouter.get("/", async (_request, response) => {
  const now = new Date();
  const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const [tenantGroups, subscriptionGroups, invoiceGroups, totalTenants, newTenants30d, provisionFailed,
    overdueSummary, collected30d, liveSubscriptions, subscriptionByPlan, planRows, failedJobs7d, runningJobs,
    recentTenants, recentJobRuns, usageTenants] = await Promise.all([
    prisma.tenant.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.subscription.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.platformInvoice.groupBy({ by: ["status"], _count: { _all: true }, _sum: { amount: true } }),
    prisma.tenant.count(),
    prisma.tenant.count({ where: { createdAt: { gte: last30Days } } }),
    prisma.tenant.count({ where: { status: "PROVISION_FAILED" } }),
    prisma.platformInvoice.aggregate({ where: { status: "ISSUED", dueDate: { lt: today } }, _count: { _all: true }, _sum: { amount: true } }),
    prisma.platformInvoice.aggregate({ where: { status: "PAID", paidAt: { gte: last30Days } }, _sum: { amount: true } }),
    prisma.subscription.findMany({ where: { status: { in: [...LIVE] } }, select: { status: true, currentPeriodEnd: true, plan: { select: { code: true, nameEn: true, priceMonthly: true, currency: true } } } }),
    prisma.subscription.groupBy({ by: ["planId"], where: { status: { in: [...LIVE] } }, _count: { _all: true } }),
    prisma.plan.findMany({ select: { id: true, code: true, nameEn: true } }),
    prisma.platformJobRun.count({ where: { status: "FAILED", createdAt: { gte: last7Days } } }),
    prisma.platformJobRun.count({ where: { status: "RUNNING" } }),
    prisma.tenant.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { id: true, name: true, slug: true, status: true, createdAt: true, subscriptions: { where: { status: { in: [...LIVE] } }, orderBy: { createdAt: "desc" }, take: 1, select: { status: true, plan: { select: { code: true, nameEn: true } } } } } }),
    prisma.platformJobRun.findMany({ orderBy: { startedAt: "desc" }, take: 5, include: { requestedBy: { select: { name: true, email: true } } } }),
    prisma.tenant.findMany({ where: { status: { in: ["READY", "SUSPENDED"] } }, select: { id: true } }),
  ]);

  const usage = { tenantsCounted: 0, properties: 0, spaces: 0, staffUsers: 0, failedTenantCounts: 0 };
  let cursor = 0;
  const usageWorkers = Array.from({ length: Math.min(8, usageTenants.length) }, async () => {
    while (cursor < usageTenants.length) {
      const { id: tenantId } = usageTenants[cursor++];
      try {
        const counts = await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
          return countTenantUsage(tx, tenantId);
        });
        usage.properties += counts.max_properties;
        usage.spaces += counts.max_spaces;
        usage.staffUsers += counts.max_staff_users;
        usage.tenantsCounted += 1;
      } catch {
        usage.failedTenantCounts += 1;
      }
    }
  });
  await Promise.all(usageWorkers);

  const tenantCounts = Object.fromEntries(tenantGroups.map((item) => [item.status, item._count._all]));
  const subscriptionCounts = Object.fromEntries(subscriptionGroups.map((item) => [item.status, item._count._all]));
  const invoiceCounts = Object.fromEntries(invoiceGroups.map((item) => [item.status, { count: item._count._all, amount: item._sum.amount?.toString() ?? "0" }]));
  const mrrByCurrency: Record<string, Prisma.Decimal> = {};
  let expiringSubscriptions30d = 0;
  const expiringCutoff = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  for (const sub of liveSubscriptions) {
    if (sub.status === "ACTIVE" && sub.plan.priceMonthly) mrrByCurrency[sub.plan.currency] = (mrrByCurrency[sub.plan.currency] ?? new Prisma.Decimal(0)).add(sub.plan.priceMonthly);
    if (sub.status !== "PAST_DUE" && sub.currentPeriodEnd && sub.currentPeriodEnd >= now && sub.currentPeriodEnd <= expiringCutoff) expiringSubscriptions30d += 1;
  }
  const planById = new Map(planRows.map((plan) => [plan.id, plan]));
  const planAdoption = subscriptionByPlan.map((item) => ({ ...planById.get(item.planId), subscriptions: item._count._all })).filter((item) => item.id);
  response.json({
    generatedAt: now.toISOString(),
    tenants: { total: totalTenants, byStatus: tenantCounts, newLast30Days: newTenants30d, provisioningFailed: provisionFailed },
    subscriptions: { byStatus: subscriptionCounts, expiringNext30Days: expiringSubscriptions30d, monthlyRecurringRevenue: Object.entries(mrrByCurrency).map(([currency, amount]) => ({ currency, amount: amount.toFixed(2) })) },
    billing: { invoicesByStatus: invoiceCounts, overdue: { count: overdueSummary._count._all, amount: overdueSummary._sum.amount?.toString() ?? "0" }, collectedLast30Days: collected30d._sum.amount?.toString() ?? "0" },
    planAdoption,
    usage,
    operations: { failedJobsLast7Days: failedJobs7d, runningJobs },
    recentTenants: recentTenants.map(({ subscriptions, ...tenant }) => ({ ...tenant, plan: subscriptions[0]?.plan ?? null, subscriptionStatus: subscriptions[0]?.status ?? null })),
    recentJobRuns: recentJobRuns.map(({ id, jobName, status, startedAt, completedAt, trigger, requestedBy }) => ({ id, jobName, status, startedAt, completedAt, trigger, requestedBy })),
  });
});
