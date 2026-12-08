import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";
import { todayIn } from "../billing/invoice-calc.js";
import { accountBalances } from "../ledger/ledger.service.js";
import type { CsvColumn } from "./reports.csv.js";

type Tx = Prisma.TransactionClient;
const D = Prisma.Decimal;
const ZERO = new D(0);
const OPEN = ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] as const;
const ROW_CAP = 5000;

/** প্রতিটি রিপোর্ট: JSON `data` + CSV এর জন্য table। */
export type Report = { data: unknown; table: { columns: CsvColumn[]; rows: Record<string, unknown>[] } };

/** property ফিল্টার; scope এর বাইরের property চাইলে 403। scope সীমিত user এ নিজের সব property তে সীমাবদ্ধ। */
function propertyScope(actor: TenantActor, propertyId?: string) {
  if (propertyId && !canAccessProperty(actor.scope, propertyId)) throw new AppError(403, "ERR_PROPERTY_FORBIDDEN", "Forbidden", "You do not have access to this property.");
  const scoped = scopedPropertyIds(actor.scope);
  return propertyId ? propertyId : scoped; // string | {in} | undefined — Prisma where এ সরাসরি বসে
}

const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
const addMonths = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
const ym = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const f = (v: Prisma.Decimal | null | undefined) => (v ?? ZERO).toFixed(2);

// ------------------------------------------------------------------ summary (dashboard)

export async function summaryReport(tx: Tx, actor: TenantActor, q: { propertyId?: string }): Promise<Report> {
  const property = propertyScope(actor, q.propertyId);
  const today = todayIn(actor.timezone);
  const from = monthStart(today);
  const to = addMonths(from, 1);
  const propFilter = property ? { propertyId: property } : {};
  const [spaces, agreements, billed, collected, open, overdue, expenses] = await Promise.all([
    tx.space.groupBy({ by: ["status"], where: { tenantId: actor.tenantId, isArchived: false, deletedAt: null, ...propFilter }, _count: { _all: true } }),
    tx.agreement.count({ where: { tenantId: actor.tenantId, status: { in: ["ACTIVE", "ENDING"] }, ...propFilter } }),
    tx.invoice.aggregate({ where: { tenantId: actor.tenantId, ...propFilter, periodStart: { gte: from, lt: to }, status: { in: ["ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE"] } }, _sum: { total: true } }),
    tx.payment.aggregate({ where: { tenantId: actor.tenantId, ...propFilter, status: "RECORDED", paidAt: { gte: from, lt: to } }, _sum: { amount: true } }),
    tx.invoice.aggregate({ where: { tenantId: actor.tenantId, ...propFilter, status: { in: [...OPEN] } }, _sum: { total: true, paidAmount: true } }),
    tx.invoice.aggregate({ where: { tenantId: actor.tenantId, ...propFilter, status: "OVERDUE" }, _sum: { total: true, paidAmount: true } }),
    tx.expense.aggregate({ where: { tenantId: actor.tenantId, ...propFilter, status: "RECORDED", expenseDate: { gte: from, lt: to } }, _sum: { amount: true } }),
  ]);
  const by = Object.fromEntries(spaces.map((s) => [s.status, s._count._all])) as Record<string, number>;
  const totalSpaces = spaces.reduce((s, x) => s + x._count._all, 0);
  const outstanding = (open._sum.total ?? ZERO).minus(open._sum.paidAmount ?? ZERO);
  const overdueAmount = (overdue._sum.total ?? ZERO).minus(overdue._sum.paidAmount ?? ZERO);
  const data = {
    month: ym(from),
    spaces: { total: totalSpaces, vacant: by.VACANT ?? 0, occupied: by.OCCUPIED ?? 0, reserved: by.RESERVED ?? 0, maintenance: by.MAINTENANCE ?? 0, occupancyRate: totalSpaces ? Math.round(((by.OCCUPIED ?? 0) / totalSpaces) * 1000) / 10 : 0 },
    activeAgreements: agreements,
    billedThisMonth: f(billed._sum.total),
    collectedThisMonth: f(collected._sum.amount),
    expensesThisMonth: f(expenses._sum.amount),
    outstanding: outstanding.toFixed(2),
    overdue: overdueAmount.toFixed(2),
  };
  return { data, table: { columns: [{ key: "metric", label: "Metric" }, { key: "value", label: "Value" }], rows: Object.entries({ ...data, spaces: undefined, ...Object.fromEntries(Object.entries(data.spaces).map(([k, v]) => [`spaces.${k}`, v])) }).filter(([, v]) => v !== undefined).map(([metric, value]) => ({ metric, value })) } };
}

// ------------------------------------------------------------------ rent roll

export async function rentRollReport(tx: Tx, actor: TenantActor, q: { propertyId?: string }): Promise<Report> {
  const property = propertyScope(actor, q.propertyId);
  const agreements = await tx.agreement.findMany({
    where: { tenantId: actor.tenantId, status: { in: ["ACTIVE", "ENDING"] }, ...(property ? { propertyId: property } : {}) },
    orderBy: [{ property: { name: "asc" } }, { number: "asc" }],
    take: ROW_CAP + 1,
    select: {
      id: true, number: true, status: true, startDate: true, endDate: true, billingDay: true, securityDeposit: true,
      property: { select: { id: true, name: true } }, renter: { select: { id: true, fullName: true, phone: true } },
      agreementSpacesByAgreement: { where: { isActive: true }, select: { rentAmount: true, space: { select: { code: true } } } },
      deposit: { select: { balance: true } },
    },
  });
  const truncated = agreements.length > ROW_CAP;
  const page = agreements.slice(0, ROW_CAP);
  const dues = await tx.invoice.groupBy({ by: ["agreementId"], where: { tenantId: actor.tenantId, agreementId: { in: page.map((a) => a.id) }, status: { in: [...OPEN] } }, _sum: { total: true, paidAmount: true } });
  const dueBy = new Map(dues.map((d) => [d.agreementId, (d._sum.total ?? ZERO).minus(d._sum.paidAmount ?? ZERO)]));
  const rows = page.map((a) => {
    const monthlyRent = a.agreementSpacesByAgreement.reduce((s, x) => s.plus(x.rentAmount), ZERO);
    return {
      property: a.property.name, agreement: a.number, status: a.status, renter: a.renter.fullName, phone: a.renter.phone,
      spaces: a.agreementSpacesByAgreement.map((x) => x.space.code).join(" / "), monthlyRent: monthlyRent.toFixed(2),
      startDate: a.startDate, endDate: a.endDate, billingDay: a.billingDay, depositAgreed: a.securityDeposit.toFixed(2), depositHeld: f(a.deposit?.balance), outstanding: (dueBy.get(a.id) ?? ZERO).toFixed(2),
    };
  });
  const totals = { monthlyRent: rows.reduce((s, r) => s.plus(r.monthlyRent), ZERO).toFixed(2), outstanding: rows.reduce((s, r) => s.plus(r.outstanding), ZERO).toFixed(2), count: rows.length };
  return {
    data: { rows, totals, truncated },
    table: { columns: [
      { key: "property", label: "Property" }, { key: "agreement", label: "Agreement" }, { key: "status", label: "Status" }, { key: "renter", label: "Renter" }, { key: "phone", label: "Phone" }, { key: "spaces", label: "Spaces" },
      { key: "monthlyRent", label: "Monthly rent" }, { key: "startDate", label: "Start" }, { key: "endDate", label: "End" }, { key: "billingDay", label: "Billing day" },
      { key: "depositAgreed", label: "Deposit agreed" }, { key: "depositHeld", label: "Deposit held" }, { key: "outstanding", label: "Outstanding" },
    ], rows },
  };
}

// ------------------------------------------------------------------ dues (aging)

const BUCKETS = ["current", "d1_30", "d31_60", "d61_90", "d90plus"] as const;
const bucketOf = (daysPastDue: number) => (daysPastDue <= 0 ? "current" : daysPastDue <= 30 ? "d1_30" : daysPastDue <= 60 ? "d31_60" : daysPastDue <= 90 ? "d61_90" : "d90plus");

export async function duesReport(tx: Tx, actor: TenantActor, q: { propertyId?: string }): Promise<Report> {
  const property = propertyScope(actor, q.propertyId);
  const today = todayIn(actor.timezone);
  const invoices = await tx.invoice.findMany({
    where: { tenantId: actor.tenantId, status: { in: [...OPEN] }, ...(property ? { propertyId: property } : {}) },
    select: { total: true, paidAmount: true, dueDate: true, renter: { select: { id: true, fullName: true, phone: true } }, property: { select: { name: true } } },
    take: 20_000,
  });
  const byRenter = new Map<string, Record<string, unknown> & { buckets: Record<(typeof BUCKETS)[number], Prisma.Decimal>; total: Prisma.Decimal; invoices: number }>();
  for (const inv of invoices) {
    const due = inv.total.minus(inv.paidAmount);
    if (due.lte(0)) continue;
    const bucket = bucketOf(Math.floor((today.getTime() - inv.dueDate.getTime()) / 86_400_000));
    const row = byRenter.get(inv.renter.id) ?? { renter: inv.renter.fullName, phone: inv.renter.phone, property: inv.property.name, buckets: { current: ZERO, d1_30: ZERO, d31_60: ZERO, d61_90: ZERO, d90plus: ZERO }, total: ZERO, invoices: 0 };
    row.buckets[bucket] = row.buckets[bucket].plus(due);
    row.total = row.total.plus(due);
    row.invoices += 1;
    byRenter.set(inv.renter.id, row);
  }
  const rows = [...byRenter.values()].sort((a, b) => b.total.comparedTo(a.total)).map((r) => ({
    renter: r.renter, phone: r.phone, property: r.property, invoices: r.invoices,
    current: r.buckets.current.toFixed(2), d1_30: r.buckets.d1_30.toFixed(2), d31_60: r.buckets.d31_60.toFixed(2), d61_90: r.buckets.d61_90.toFixed(2), d90plus: r.buckets.d90plus.toFixed(2), total: r.total.toFixed(2),
  }));
  const totals = Object.fromEntries(["current", "d1_30", "d31_60", "d61_90", "d90plus", "total"].map((k) => [k, rows.reduce((s, r) => s.plus(String((r as Record<string, unknown>)[k])), ZERO).toFixed(2)]));
  return {
    data: { asOf: today, rows, totals },
    table: { columns: [
      { key: "renter", label: "Renter" }, { key: "phone", label: "Phone" }, { key: "property", label: "Property" }, { key: "invoices", label: "Open invoices" },
      { key: "current", label: "Not yet due" }, { key: "d1_30", label: "1-30 days" }, { key: "d31_60", label: "31-60 days" }, { key: "d61_90", label: "61-90 days" }, { key: "d90plus", label: "90+ days" }, { key: "total", label: "Total due" },
    ], rows },
  };
}

// ------------------------------------------------------------------ collection (monthly)

export async function collectionReport(tx: Tx, actor: TenantActor, q: { propertyId?: string; from?: Date; to?: Date }): Promise<Report> {
  const property = propertyScope(actor, q.propertyId);
  const today = todayIn(actor.timezone);
  const to = q.to ? monthStart(q.to) : monthStart(today);
  const from = q.from ? monthStart(q.from) : addMonths(to, -11);
  if (from > to || (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth() > 35) throw new AppError(422, "ERR_REPORT_RANGE", "Validation Error", "Choose a range of at most 36 months.");
  const end = addMonths(to, 1);
  const propSql = property
    ? typeof property === "string" ? Prisma.sql`AND property_id = ${property}::uuid` : Prisma.sql`AND property_id IN (${Prisma.join(property.in.map((id) => Prisma.sql`${id}::uuid`))})`
    : Prisma.empty;
  if (typeof property === "object" && property.in.length === 0) return { data: { rows: [], totals: { invoiced: "0.00", collected: "0.00" } }, table: { columns: [], rows: [] } };
  const [invoiced, collected] = await Promise.all([
    tx.$queryRaw<{ m: Date; amount: Prisma.Decimal }[]>`SELECT date_trunc('month', period_start)::date AS m, SUM(total) AS amount FROM invoices WHERE tenant_id = ${actor.tenantId}::uuid AND status IN ('ISSUED','PARTIALLY_PAID','PAID','OVERDUE') AND period_start >= ${from} AND period_start < ${end} ${propSql} GROUP BY 1`,
    tx.$queryRaw<{ m: Date; amount: Prisma.Decimal }[]>`SELECT date_trunc('month', paid_at AT TIME ZONE ${actor.timezone})::date AS m, SUM(amount) AS amount FROM payments WHERE tenant_id = ${actor.tenantId}::uuid AND status = 'RECORDED' AND paid_at >= ${from} AND paid_at < ${end} ${propSql} GROUP BY 1`,
  ]);
  const key = (d: Date) => ym(new Date(d));
  const inv = new Map(invoiced.map((r) => [key(r.m), new D(r.amount)]));
  const col = new Map(collected.map((r) => [key(r.m), new D(r.amount)]));
  const rows: Record<string, unknown>[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) {
    const i = inv.get(ym(m)) ?? ZERO;
    const c = col.get(ym(m)) ?? ZERO;
    rows.push({ month: ym(m), invoiced: i.toFixed(2), collected: c.toFixed(2), collectionRate: i.isZero() ? null : Math.round(c.div(i).toNumber() * 1000) / 10 });
  }
  const totals = { invoiced: rows.reduce((s, r) => s.plus(r.invoiced as string), ZERO).toFixed(2), collected: rows.reduce((s, r) => s.plus(r.collected as string), ZERO).toFixed(2) };
  return { data: { rows, totals }, table: { columns: [{ key: "month", label: "Month" }, { key: "invoiced", label: "Invoiced" }, { key: "collected", label: "Collected" }, { key: "collectionRate", label: "Collection %" }], rows } };
}

// ------------------------------------------------------------------ occupancy

export async function occupancyReport(tx: Tx, actor: TenantActor, q: { propertyId?: string }): Promise<Report> {
  const property = propertyScope(actor, q.propertyId);
  const [props, groups] = await Promise.all([
    tx.property.findMany({ where: { tenantId: actor.tenantId, ...(property ? { id: property } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    tx.space.groupBy({ by: ["propertyId", "status"], where: { tenantId: actor.tenantId, isArchived: false, deletedAt: null, ...(property ? { propertyId: property } : {}) }, _count: { _all: true } }),
  ]);
  const rows = props.map((p) => {
    const c = (s: string) => groups.find((g) => g.propertyId === p.id && g.status === s)?._count._all ?? 0;
    const total = c("VACANT") + c("OCCUPIED") + c("RESERVED") + c("MAINTENANCE");
    return { property: p.name, total, occupied: c("OCCUPIED"), vacant: c("VACANT"), reserved: c("RESERVED"), maintenance: c("MAINTENANCE"), occupancyRate: total ? Math.round((c("OCCUPIED") / total) * 1000) / 10 : 0 };
  });
  return { data: { rows }, table: { columns: [{ key: "property", label: "Property" }, { key: "total", label: "Spaces" }, { key: "occupied", label: "Occupied" }, { key: "vacant", label: "Vacant" }, { key: "reserved", label: "Reserved" }, { key: "maintenance", label: "Maintenance" }, { key: "occupancyRate", label: "Occupancy %" }], rows } };
}

// ------------------------------------------------------------------ profit & loss (ledger থেকে)

export async function profitLossReport(tx: Tx, actor: TenantActor, q: { propertyId?: string; from?: Date; to?: Date }): Promise<Report> {
  // ledger এর property ফিল্টার একটি property তে; একাধিক property র scope এ একটি বেছে নিতে হবে
  if (!actor.scope.all && !q.propertyId) throw new AppError(422, "ERR_PROPERTY_REQUIRED", "Validation Error", "Choose a property for this report.");
  propertyScope(actor, q.propertyId);
  const accounts = await accountBalances(tx, actor.tenantId, { propertyId: q.propertyId, from: q.from, to: q.to });
  const pick = (type: string) => accounts.filter((a) => a.type === type && (a.debit !== "0.00" || a.credit !== "0.00")).map((a) => ({ code: a.code, name: a.name, amount: a.balance }));
  const income = pick("INCOME");
  const expense = pick("EXPENSE");
  const sum = (items: { amount: string }[]) => items.reduce((s, i) => s.plus(i.amount), ZERO);
  const totalIncome = sum(income);
  const totalExpense = sum(expense);
  const rows = [
    ...income.map((i) => ({ section: "Income", code: i.code, name: i.name, amount: i.amount })),
    { section: "Income", code: "", name: "Total income", amount: totalIncome.toFixed(2) },
    ...expense.map((i) => ({ section: "Expense", code: i.code, name: i.name, amount: i.amount })),
    { section: "Expense", code: "", name: "Total expense", amount: totalExpense.toFixed(2) },
    { section: "Result", code: "", name: "Net profit", amount: totalIncome.minus(totalExpense).toFixed(2) },
  ];
  return {
    data: { income, expense, totalIncome: totalIncome.toFixed(2), totalExpense: totalExpense.toFixed(2), netProfit: totalIncome.minus(totalExpense).toFixed(2) },
    table: { columns: [{ key: "section", label: "Section" }, { key: "code", label: "Code" }, { key: "name", label: "Account" }, { key: "amount", label: "Amount" }], rows },
  };
}
