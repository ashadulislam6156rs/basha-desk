// প্রবাহ ১ (Tenant → Platform)। ভাড়ার invoice (Renter → Tenant) থেকে সম্পূর্ণ আলাদা।
// MVP: gateway নেই। Platform Admin invoice দেয় → Tenant bKash/ব্যাংকে পাঠায় → Admin "Paid" চিহ্নিত করে।
import { Prisma, type PaymentMethod, type PlatformInvoiceStatus } from "@prisma/client";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { type ListQuery, paginationMeta } from "../../common/list-query.js";
import { env } from "../../config/env.js";
import { prisma } from "../../db/prisma.js";
import { accessState, addDays, addMonths, type LiveSubscriptionStatus } from "./subscription-lifecycle.js";

export type PlatformActor = { platformUserId: string; ip?: string; requestId: string };

export const CreatePlatformInvoiceSchema = z.object({
  tenantId: z.string().uuid(),
  months: z.coerce.number().int().min(1).max(24).default(12),
  // না দিলে plan.priceMonthly × months (Enterprise এ দাম নেই, তাই সেখানে বাধ্যতামূলক)
  amount: z.coerce.number().positive().max(10_000_000).optional(),
  dueInDays: z.coerce.number().int().min(0).max(60).default(7),
});
export type CreatePlatformInvoiceInput = z.infer<typeof CreatePlatformInvoiceSchema>;

export const MarkPaidSchema = z
  .object({
    method: z.enum(["CASH", "BKASH", "NAGAD", "ROCKET", "BANK", "CARD", "OTHER"]),
    reference: z.string().trim().max(120).optional(),
    paidAt: z.coerce.date().optional(),
  })
  .refine((v) => v.method === "CASH" || v.method === "OTHER" || !!v.reference, {
    message: "A transaction reference is required for bKash/Nagad/Rocket/Bank/Card.",
    path: ["reference"],
  });
export type MarkPaidInput = z.infer<typeof MarkPaidSchema>;

const LIVE: Prisma.SubscriptionWhereInput = { status: { in: ["TRIALING", "ACTIVE", "PAST_DUE"] } };

/** UTC midnight (Postgres DATE কলামের জন্য) */
const dateOnly = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

async function nextInvoiceNumber(tx: Prisma.TransactionClient, now: Date) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('platform_invoice_number', 0))`;
  const prefix = `PI-${now.getUTCFullYear()}-`;
  const last = await tx.platformInvoice.findFirst({
    where: { number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const seq = last ? Number(last.number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(5, "0")}`;
}

export async function listPlatformInvoices(
  query: ListQuery,
  filters: { tenantId?: string; status?: PlatformInvoiceStatus },
) {
  const where: Prisma.PlatformInvoiceWhereInput = {
    ...(filters.tenantId ? { tenantId: filters.tenantId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(query.search
      ? { OR: [{ number: { contains: query.search, mode: "insensitive" } }, { tenant: { slug: { contains: query.search } } }] }
      : {}),
  };
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.PlatformInvoiceOrderByWithRelationInput[];
  const [invoices, total] = await prisma.$transaction([
    prisma.platformInvoice.findMany({
      where,
      orderBy,
      skip: query.skip,
      take: query.take,
      include: {
        tenant: { select: { id: true, slug: true, name: true } },
        platformPaymentsByPlatformInvoice: {
          orderBy: { paidAt: "desc" },
          take: 1,
          select: { id: true, amount: true, method: true, reference: true, paidAt: true },
        },
      },
    }),
    prisma.platformInvoice.count({ where }),
  ]);
  return { data: invoices, meta: paginationMeta(query.page, query.pageSize, total) };
}

/**
 * পরের মেয়াদের invoice। মেয়াদ শুরু = বর্তমান মেয়াদ/trial যেদিন শেষ (grace এর মধ্যে হলেও),
 * grace পার হয়ে গেলে আজ থেকে (suspend থাকা সময়ের টাকা নেওয়া হয় না)।
 */
export async function createPlatformInvoice(input: CreatePlatformInvoiceInput, actor: PlatformActor) {
  return prisma.$transaction(async (tx) => {
    const subscription = await tx.subscription.findFirst({
      where: { tenantId: input.tenantId, ...LIVE },
      orderBy: { createdAt: "desc" },
      include: { plan: true },
    });
    if (!subscription) {
      throw new AppError(409, "ERR_SUBSCRIPTION_INACTIVE", "Conflict", "This tenant has no live subscription to bill.");
    }
    const open = await tx.platformInvoice.findFirst({
      where: { subscriptionId: subscription.id, status: { in: ["DRAFT", "ISSUED"] } },
      select: { number: true },
    });
    if (open) {
      throw new AppError(409, "ERR_INVOICE_OPEN", "Conflict", `Invoice ${open.number} is still unpaid. Mark it paid or void it first.`);
    }

    const amount =
      input.amount ??
      (subscription.plan.priceMonthly ? Number(subscription.plan.priceMonthly) * input.months : null);
    if (!amount) {
      throw new AppError(422, "ERR_AMOUNT_REQUIRED", "Validation Error", "This plan has no list price; provide an amount.");
    }

    const now = new Date();
    const access = accessState(
      { ...subscription, status: subscription.status as LiveSubscriptionStatus },
      now,
      env.TENANT_GRACE_DAYS,
    );
    const start = access.state === "expired" || !access.paidThrough ? now : access.paidThrough;
    const periodStart = dateOnly(start);
    const periodEnd = dateOnly(addMonths(start, input.months));

    const invoice = await tx.platformInvoice.create({
      data: {
        tenantId: input.tenantId,
        subscriptionId: subscription.id,
        number: await nextInvoiceNumber(tx, now),
        periodStart,
        periodEnd,
        amount: new Prisma.Decimal(amount.toFixed(2)),
        currency: subscription.plan.currency,
        status: "ISSUED",
        issuedAt: now,
        dueDate: dateOnly(addDays(now, input.dueInDays)),
      },
    });
    await tx.platformAuditLog.create({
      data: {
        platformUserId: actor.platformUserId,
        tenantId: input.tenantId,
        action: "platform.invoice.issue",
        entityType: "platform_invoice",
        entityId: invoice.id,
        after: { number: invoice.number, amount: invoice.amount.toString(), months: input.months, planCode: subscription.plan.code },
        ip: actor.ip,
        requestId: actor.requestId,
      },
    });
    return invoice;
  });
}

/**
 * Payment রেকর্ড → invoice PAID → subscription ACTIVE, মেয়াদ invoice.periodEnd পর্যন্ত বাড়ে।
 * বকেয়ার কারণে suspend থাকলে workspace আবার READY।
 */
export async function markPlatformInvoicePaid(invoiceId: string, input: MarkPaidInput, actor: PlatformActor) {
  return prisma.$transaction(async (tx) => {
    // একই invoice দুবার paid হওয়া আটকাতে row lock
    await tx.$queryRaw`SELECT id FROM platform_invoices WHERE id = ${invoiceId}::uuid FOR UPDATE`;
    const invoice = await tx.platformInvoice.findUnique({ where: { id: invoiceId }, include: { subscription: true } });
    if (!invoice) throw new AppError(404, "ERR_INVOICE_NOT_FOUND", "Not Found", "Platform invoice not found.");
    if (invoice.status !== "ISSUED") {
      throw new AppError(409, "ERR_INVOICE_STATE", "Conflict", `Only ISSUED invoices can be marked paid (current: ${invoice.status}).`);
    }
    if (invoice.subscription.status === "CANCELLED") {
      throw new AppError(409, "ERR_SUBSCRIPTION_INACTIVE", "Conflict", "The subscription for this invoice is cancelled.");
    }

    const paidAt = input.paidAt ?? new Date();
    const payment = await tx.platformPayment.create({
      data: {
        tenantId: invoice.tenantId,
        platformInvoiceId: invoice.id,
        amount: invoice.amount,
        method: input.method as PaymentMethod,
        reference: input.reference,
        paidAt,
        recordedByPlatformUserId: actor.platformUserId,
      },
    });
    await tx.platformInvoice.update({ where: { id: invoice.id }, data: { status: "PAID", paidAt } });

    const prevEnd = invoice.subscription.currentPeriodEnd;
    const currentPeriodEnd = prevEnd && prevEnd > invoice.periodEnd ? prevEnd : invoice.periodEnd;
    const subscription = await tx.subscription.update({
      where: { id: invoice.subscriptionId },
      data: { status: "ACTIVE", currentPeriodStart: invoice.periodStart, currentPeriodEnd },
      select: { id: true, status: true, currentPeriodStart: true, currentPeriodEnd: true },
    });

    const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: invoice.tenantId }, select: { status: true, statusReason: true } });
    let reactivated = false;
    if (tenant.status === "SUSPENDED" && tenant.statusReason === SUSPEND_REASON_NONPAYMENT) {
      await tx.tenant.update({ where: { id: invoice.tenantId }, data: { status: "READY", statusReason: null, suspendedAt: null } });
      reactivated = true;
    }

    await tx.platformAuditLog.create({
      data: {
        platformUserId: actor.platformUserId,
        tenantId: invoice.tenantId,
        action: "platform.invoice.mark_paid",
        entityType: "platform_invoice",
        entityId: invoice.id,
        before: { status: invoice.status, subscriptionStatus: invoice.subscription.status },
        after: {
          status: "PAID",
          paymentId: payment.id,
          method: input.method,
          currentPeriodEnd: currentPeriodEnd.toISOString(),
          tenantReactivated: reactivated,
        },
        ip: actor.ip,
        requestId: actor.requestId,
      },
    });
    return { invoiceId: invoice.id, payment, subscription, tenantReactivated: reactivated };
  });
}

export async function voidPlatformInvoice(invoiceId: string, reason: string, actor: PlatformActor) {
  return prisma.$transaction(async (tx) => {
    const voided = await tx.platformInvoice.updateMany({
      where: { id: invoiceId, status: { in: ["DRAFT", "ISSUED"] } },
      data: { status: "VOID" },
    });
    if (voided.count !== 1) {
      throw new AppError(409, "ERR_INVOICE_STATE", "Conflict", "Only DRAFT or ISSUED invoices can be voided.");
    }
    const invoice = await tx.platformInvoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { tenantId: true, number: true } });
    await tx.platformAuditLog.create({
      data: {
        platformUserId: actor.platformUserId,
        tenantId: invoice.tenantId,
        action: "platform.invoice.void",
        entityType: "platform_invoice",
        entityId: invoiceId,
        after: { number: invoice.number, reason },
        ip: actor.ip,
        requestId: actor.requestId,
      },
    });
    return { id: invoiceId, status: "VOID" as const };
  });
}

/** Daily job grace শেষে এই কারণে suspend করে; paid হলে শুধু এই কারণের suspend অটো-উঠে যায়। */
export const SUSPEND_REASON_NONPAYMENT = "PAYMENT_OVERDUE";
