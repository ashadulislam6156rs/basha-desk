// অফার/ক্যাম্পেইন: তৈরি-সম্পাদনা, যোগ্যতা যাচাই, claim, ইনভয়েসে ছাড় প্রয়োগ, রিপোর্ট।
// ইনভয়েসে একসঙ্গে সর্বোচ্চ একটি অফার (সবচেয়ে বেশি ছাড়টি) — stacking নেই।
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { prisma } from "../../db/prisma.js";
import { computeDiscount, isExhausted, normalizeCode, type OfferTerms } from "./offer-calc.js";

type Tx = Prisma.TransactionClient;
export type OfferActor = { platformUserId: string | null; ip?: string; requestId: string };

const money = (n: number) => new Prisma.Decimal(n.toFixed(2));

export const OfferInput = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).nullish().transform((v) => v || null),
  code: z.string().trim().max(40).nullish().transform((v) => (v ? normalizeCode(v) : null)).refine((v) => v === null || /^[A-Z0-9_-]{3,40}$/.test(v), "Code must be 3-40 letters, digits, - or _."),
  type: z.enum(["PERCENT", "FIXED"]),
  value: z.coerce.number().positive().max(10_000_000),
  duration: z.enum(["ONCE", "MONTHS", "FOREVER"]),
  durationMonths: z.coerce.number().int().min(1).max(60).nullish().transform((v) => v ?? null),
  autoApply: z.boolean().default(false),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullish().transform((v) => v ?? null),
  maxRedemptions: z.coerce.number().int().min(1).max(1_000_000).nullish().transform((v) => v ?? null),
  perTenantLimit: z.coerce.number().int().min(1).max(20).default(1),
  isActive: z.boolean().default(true),
  planIds: z.array(z.string().uuid()).max(50).default([]),
}).superRefine((v, ctx) => {
  if (v.type === "PERCENT" && v.value > 100) ctx.addIssue({ code: "custom", path: ["value"], message: "Percent cannot exceed 100." });
  if (v.duration === "MONTHS" && !v.durationMonths) ctx.addIssue({ code: "custom", path: ["durationMonths"], message: "Number of months is required." });
  if (v.endsAt && v.endsAt <= v.startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End must be after start." });
  if (!v.autoApply && !v.code) ctx.addIssue({ code: "custom", path: ["code"], message: "A promo code is required unless the offer applies automatically." });
});
export type OfferInputType = z.infer<typeof OfferInput>;

const termsOf = (offer: { type: "PERCENT" | "FIXED"; value: Prisma.Decimal; duration: "ONCE" | "MONTHS" | "FOREVER"; durationMonths: number | null }): OfferTerms => ({
  type: offer.type, value: Number(offer.value), duration: offer.duration, durationMonths: offer.durationMonths,
});

type OfferWithPlans = Prisma.OfferGetPayload<{ include: { plans: true } }>;

/** অফারটি এখন এই প্ল্যানের জন্য চালু ও ব্যবহারযোগ্য কি? কারণ (বাংলা-নিরপেক্ষ ইংরেজি) বা null */
function inactiveReason(offer: OfferWithPlans, planId: string, now: Date): string | null {
  if (!offer.isActive) return "This offer is not active.";
  if (offer.startsAt > now) return "This offer has not started yet.";
  if (offer.endsAt && offer.endsAt <= now) return "This offer has expired.";
  if (offer.plans.length > 0 && !offer.plans.some((p) => p.planId === planId)) return "This offer does not apply to your plan.";
  return null;
}

async function lockOffer(tx: Tx, offerId: string) {
  await tx.$queryRaw`SELECT id FROM offers WHERE id = ${offerId}::uuid FOR UPDATE`;
}

/** নতুন claim এর যোগ্যতা: সময়/প্ল্যান + মোট সীমা + প্রতি ওয়ার্কস্পেস সীমা (offer row lock এর ভেতরে ডাকুন) */
async function assertClaimable(tx: Tx, offer: OfferWithPlans, tenantId: string, planId: string, now: Date) {
  const reason = inactiveReason(offer, planId, now);
  if (reason) throw new AppError(422, "ERR_OFFER_UNAVAILABLE", "Unprocessable Entity", reason);
  const [total, mine] = await Promise.all([
    tx.offerRedemption.count({ where: { offerId: offer.id, status: { not: "REVOKED" } } }),
    tx.offerRedemption.count({ where: { offerId: offer.id, tenantId, status: { not: "REVOKED" } } }),
  ]);
  if (offer.maxRedemptions !== null && total >= offer.maxRedemptions) throw new AppError(422, "ERR_OFFER_EXHAUSTED", "Unprocessable Entity", "This offer has reached its redemption limit.");
  if (mine >= offer.perTenantLimit) throw new AppError(422, "ERR_OFFER_ALREADY_USED", "Unprocessable Entity", "This workspace has already used this offer.");
}

async function liveSubscription(tx: Tx, tenantId: string) {
  const subscription = await tx.subscription.findFirst({
    where: { tenantId, status: { in: ["TRIALING", "ACTIVE", "PAST_DUE"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true, planId: true },
  });
  if (!subscription) throw new AppError(409, "ERR_SUBSCRIPTION_INACTIVE", "Conflict", "This workspace has no live subscription.");
  return subscription;
}

/** কোড বা অফার-আইডি দিয়ে ওয়ার্কস্পেসের সাবস্ক্রিপশনে অফার যুক্ত করা (টেন্যান্ট কোড দিলে CODE, অ্যাডমিন দিলে ADMIN) */
export async function claimOffer(
  tenantId: string,
  ref: { code: string } | { offerId: string },
  source: "CODE" | "ADMIN" | "AUTO",
  actor: OfferActor,
) {
  return prisma.$transaction(async (tx) => {
    const offer = await tx.offer.findFirst({
      where: "code" in ref ? { code: normalizeCode(ref.code) } : { id: ref.offerId },
      include: { plans: true },
    });
    // কোড ভুল হলে ও নিষ্ক্রিয় হলে একই বার্তা — কোড আন্দাজ করা কঠিন করতে
    if (!offer) throw new AppError(404, "ERR_OFFER_NOT_FOUND", "Not Found", "This promo code is not valid.");
    await lockOffer(tx, offer.id);
    const subscription = await liveSubscription(tx, tenantId);
    await assertClaimable(tx, offer, tenantId, subscription.planId, new Date());
    const existing = await tx.offerRedemption.findUnique({ where: { offerId_subscriptionId: { offerId: offer.id, subscriptionId: subscription.id } } });
    if (existing) throw new AppError(409, "ERR_OFFER_ALREADY_USED", "Conflict", "This offer is already attached to the subscription.");
    const redemption = await tx.offerRedemption.create({ data: { offerId: offer.id, tenantId, subscriptionId: subscription.id, source } });
    await tx.platformAuditLog.create({ data: {
      platformUserId: actor.platformUserId, tenantId, action: "platform.offer.claim", entityType: "offer_redemption", entityId: redemption.id,
      after: { offerId: offer.id, name: offer.name, source }, ip: actor.ip, requestId: actor.requestId,
    } });
    return { redemption, offer };
  });
}

export type PricedInvoice = {
  subtotal: number; discount: number; discountMonths: number; total: number;
  offer: null | { id: string; name: string; code: string | null; redemptionId: string | null; source: string };
};

/**
 * ইনভয়েসের দাম + সবচেয়ে ভালো অফার। `commit=false` হলে শুধু প্রিভিউ (DB তে লেখে না)।
 * প্রার্থী: (১) ওয়ার্কস্পেসের ACTIVE redemption, (২) চালু autoApply অফার যা এখনও নেওয়া হয়নি।
 * `skipOffers` হলে ছাড় ছাড়াই।
 */
export async function priceInvoice(
  tx: Tx,
  args: { tenantId: string; subscriptionId: string; planId: string; subtotal: number; months: number; now: Date; commit: boolean; skipOffers?: boolean },
): Promise<PricedInvoice & { redemptionId: string | null }> {
  const none = { subtotal: args.subtotal, discount: 0, discountMonths: 0, total: args.subtotal, offer: null, redemptionId: null };
  if (args.skipOffers) return none;

  type Candidate = { redemptionId: string | null; offer: OfferWithPlans; monthsUsed: number; source: string };
  const candidates: Candidate[] = [];
  const active = await tx.offerRedemption.findMany({
    where: { tenantId: args.tenantId, subscriptionId: args.subscriptionId, status: "ACTIVE" },
    include: { offer: { include: { plans: true } } },
  });
  for (const r of active) candidates.push({ redemptionId: r.id, offer: r.offer, monthsUsed: r.monthsUsed, source: r.source });

  const claimedIds = new Set((await tx.offerRedemption.findMany({ where: { tenantId: args.tenantId, subscriptionId: args.subscriptionId }, select: { offerId: true } })).map((r) => r.offerId));
  const autos = await tx.offer.findMany({
    where: { autoApply: true, isActive: true, startsAt: { lte: args.now }, OR: [{ endsAt: null }, { endsAt: { gt: args.now } }] },
    include: { plans: true },
  });
  for (const offer of autos) if (!claimedIds.has(offer.id)) candidates.push({ redemptionId: null, offer, monthsUsed: 0, source: "AUTO" });

  let best: (Candidate & { discount: number; discountMonths: number }) | null = null;
  for (const c of candidates) {
    // ইতোমধ্যে claim করা অফারের মেয়াদ/সীমা: সময়-জানালা ও প্ল্যান দেখা হয়; মোট-সীমা আর দেখা হয় না (আগেই জায়গা নেওয়া)
    if (inactiveReason(c.offer, args.planId, args.now)) continue;
    if (!c.redemptionId) {
      const [total, mine] = await Promise.all([
        tx.offerRedemption.count({ where: { offerId: c.offer.id, status: { not: "REVOKED" } } }),
        tx.offerRedemption.count({ where: { offerId: c.offer.id, tenantId: args.tenantId, status: { not: "REVOKED" } } }),
      ]);
      if (c.offer.maxRedemptions !== null && total >= c.offer.maxRedemptions) continue;
      if (mine >= c.offer.perTenantLimit) continue;
    }
    const result = computeDiscount(termsOf(c.offer), args.subtotal, args.months, c.monthsUsed);
    if (result.discount > 0 && (!best || result.discount > best.discount)) best = { ...c, ...result };
  }
  if (!best) return none;

  let redemptionId = best.redemptionId;
  if (args.commit && !redemptionId) {
    // auto অফার এই ইনভয়েসে প্রথমবার: row lock নিয়ে আবার সীমা দেখে redemption বানানো
    await lockOffer(tx, best.offer.id);
    await assertClaimable(tx, best.offer, args.tenantId, args.planId, args.now);
    redemptionId = (await tx.offerRedemption.create({ data: { offerId: best.offer.id, tenantId: args.tenantId, subscriptionId: args.subscriptionId, source: "AUTO" } })).id;
  }
  return {
    subtotal: args.subtotal, discount: best.discount, discountMonths: best.discountMonths, total: Math.round((args.subtotal - best.discount) * 100) / 100,
    offer: { id: best.offer.id, name: best.offer.name, code: best.offer.code, redemptionId, source: best.source }, redemptionId,
  };
}

/** ইনভয়েস issue এর পর ব্যবহার গণনা (months/টাকা) ও প্রয়োজনে redemption শেষ চিহ্নিত */
export async function recordRedemptionUse(tx: Tx, redemptionId: string, discount: number, discountMonths: number) {
  const r = await tx.offerRedemption.update({
    where: { id: redemptionId },
    data: { monthsUsed: { increment: discountMonths }, discountTotal: { increment: money(discount) } },
    include: { offer: true },
  });
  if (r.status === "ACTIVE" && isExhausted(termsOf(r.offer), r.monthsUsed)) await tx.offerRedemption.update({ where: { id: r.id }, data: { status: "EXHAUSTED" } });
}

/** ইনভয়েস void হলে ব্যবহার ফেরত — ছাড়টি আবার পরের ইনভয়েসে পাওয়া যাবে */
export async function reverseRedemptionUse(tx: Tx, invoice: { offerRedemptionId: string | null; discountAmount: Prisma.Decimal; discountMonths: number }) {
  if (!invoice.offerRedemptionId || invoice.discountMonths <= 0) return;
  const r = await tx.offerRedemption.update({
    where: { id: invoice.offerRedemptionId },
    data: { monthsUsed: { decrement: invoice.discountMonths }, discountTotal: { decrement: invoice.discountAmount } },
  });
  if (r.status === "EXHAUSTED") await tx.offerRedemption.update({ where: { id: r.id }, data: { status: "ACTIVE" } });
}

// ---------------- অ্যাডমিন CRUD ও রিপোর্ট ----------------
export type OfferStatus = "ACTIVE" | "SCHEDULED" | "EXPIRED" | "INACTIVE";
export function offerStatus(offer: { isActive: boolean; startsAt: Date; endsAt: Date | null }, now = new Date()): OfferStatus {
  if (!offer.isActive) return "INACTIVE";
  if (offer.startsAt > now) return "SCHEDULED";
  if (offer.endsAt && offer.endsAt <= now) return "EXPIRED";
  return "ACTIVE";
}

export async function listOffers() {
  const [offers, stats, revenue] = await Promise.all([
    prisma.offer.findMany({ orderBy: { createdAt: "desc" }, include: { plans: { include: { plan: { select: { code: true, nameBn: true, nameEn: true } } } } } }),
    prisma.offerRedemption.groupBy({ by: ["offerId"], where: { status: { not: "REVOKED" } }, _count: { _all: true }, _sum: { discountTotal: true, monthsUsed: true } }),
    // পরিশোধিত ইনভয়েস থেকে অফার-সংশ্লিষ্ট নিট আয়
    prisma.$queryRaw<Array<{ offer_id: string; paid_invoices: bigint; net_revenue: Prisma.Decimal | null; discount_given: Prisma.Decimal | null }>>`
      SELECT r.offer_id, COUNT(i.id) AS paid_invoices, SUM(i.amount) AS net_revenue, SUM(i.discount_amount) AS discount_given
      FROM platform_invoices i JOIN offer_redemptions r ON r.id = i.offer_redemption_id
      WHERE i.status = 'PAID' GROUP BY r.offer_id`,
  ]);
  const statBy = new Map(stats.map((s) => [s.offerId, s]));
  const revBy = new Map(revenue.map((r) => [r.offer_id, r]));
  const now = new Date();
  return offers.map((o) => ({
    ...o,
    status: offerStatus(o, now),
    plans: o.plans.map((p) => p.plan),
    planIds: o.plans.map((p) => p.planId),
    redemptionCount: statBy.get(o.id)?._count._all ?? 0,
    discountPlanned: statBy.get(o.id)?._sum.discountTotal?.toString() ?? "0",
    paidInvoices: Number(revBy.get(o.id)?.paid_invoices ?? 0),
    netRevenue: revBy.get(o.id)?.net_revenue?.toString() ?? "0",
    discountGiven: revBy.get(o.id)?.discount_given?.toString() ?? "0",
  }));
}

async function assertPlansExist(planIds: string[]) {
  if (planIds.length === 0) return;
  const found = await prisma.plan.count({ where: { id: { in: planIds } } });
  if (found !== new Set(planIds).size) throw new AppError(422, "ERR_PLAN_NOT_FOUND", "Unprocessable Entity", "One or more selected plans do not exist.");
}

export async function createOffer(input: OfferInputType, actor: OfferActor) {
  await assertPlansExist(input.planIds);
  if (input.code && await prisma.offer.findUnique({ where: { code: input.code }, select: { id: true } })) {
    throw new AppError(409, "ERR_OFFER_CODE_EXISTS", "Conflict", "This promo code is already in use.");
  }
  return prisma.$transaction(async (tx) => {
    const offer = await tx.offer.create({ data: {
      name: input.name, description: input.description, code: input.code, type: input.type, value: money(input.value),
      duration: input.duration, durationMonths: input.duration === "MONTHS" ? input.durationMonths : null, autoApply: input.autoApply,
      startsAt: input.startsAt, endsAt: input.endsAt, maxRedemptions: input.maxRedemptions, perTenantLimit: input.perTenantLimit,
      isActive: input.isActive, createdById: actor.platformUserId,
      plans: { create: [...new Set(input.planIds)].map((planId) => ({ planId })) },
    } });
    await tx.platformAuditLog.create({ data: {
      platformUserId: actor.platformUserId, action: "platform.offer.create", entityType: "offer", entityId: offer.id,
      after: { name: offer.name, code: offer.code, type: offer.type, value: offer.value.toString(), duration: offer.duration, autoApply: offer.autoApply, planIds: input.planIds },
      ip: actor.ip, requestId: actor.requestId,
    } });
    return offer;
  });
}

export async function updateOffer(id: string, input: OfferInputType, actor: OfferActor) {
  await assertPlansExist(input.planIds);
  return prisma.$transaction(async (tx) => {
    await lockOffer(tx, id);
    const before = await tx.offer.findUnique({ where: { id }, include: { plans: true } });
    if (!before) throw new AppError(404, "ERR_OFFER_NOT_FOUND", "Not Found", "Offer not found.");
    const used = await tx.offerRedemption.count({ where: { offerId: id } });
    if (used > 0) {
      // ব্যবহার শুরু হলে গ্রাহক-সংশ্লিষ্ট শর্ত বদলানো যায় না; শুধু নাম/বিবরণ, সময়সীমা, সীমা, চালু/বন্ধ বদলানো যায়
      const sameTerms = before.type === input.type && Number(before.value) === input.value && before.duration === input.duration
        && (before.durationMonths ?? null) === (input.duration === "MONTHS" ? input.durationMonths : null) && before.code === input.code;
      if (!sameTerms) throw new AppError(409, "ERR_OFFER_IN_USE", "Conflict", "Discount type, value, duration and code cannot change after the offer has been used. Create a new offer instead.");
      if (input.maxRedemptions !== null && input.maxRedemptions < used) throw new AppError(409, "ERR_OFFER_LIMIT", "Conflict", `The limit cannot be below the ${used} redemptions already made.`);
    }
    if (input.code && input.code !== before.code && await tx.offer.findUnique({ where: { code: input.code }, select: { id: true } })) {
      throw new AppError(409, "ERR_OFFER_CODE_EXISTS", "Conflict", "This promo code is already in use.");
    }
    const offer = await tx.offer.update({ where: { id }, data: {
      name: input.name, description: input.description, code: input.code, type: input.type, value: money(input.value),
      duration: input.duration, durationMonths: input.duration === "MONTHS" ? input.durationMonths : null, autoApply: input.autoApply,
      startsAt: input.startsAt, endsAt: input.endsAt, maxRedemptions: input.maxRedemptions, perTenantLimit: input.perTenantLimit, isActive: input.isActive,
    } });
    await tx.offerPlan.deleteMany({ where: { offerId: id } });
    await tx.offerPlan.createMany({ data: [...new Set(input.planIds)].map((planId) => ({ offerId: id, planId })) });
    await tx.platformAuditLog.create({ data: {
      platformUserId: actor.platformUserId, action: before.isActive && !input.isActive ? "platform.offer.deactivate" : "platform.offer.update", entityType: "offer", entityId: id,
      before: { name: before.name, code: before.code, value: before.value.toString(), isActive: before.isActive, endsAt: before.endsAt, planIds: before.plans.map((p) => p.planId) },
      after: { name: offer.name, code: offer.code, value: offer.value.toString(), isActive: offer.isActive, endsAt: offer.endsAt, planIds: input.planIds },
      ip: actor.ip, requestId: actor.requestId,
    } });
    return offer;
  });
}

export async function setOfferActive(id: string, isActive: boolean, actor: OfferActor) {
  const before = await prisma.offer.findUnique({ where: { id }, select: { id: true, isActive: true, name: true } });
  if (!before) throw new AppError(404, "ERR_OFFER_NOT_FOUND", "Not Found", "Offer not found.");
  await prisma.$transaction([
    prisma.offer.update({ where: { id }, data: { isActive } }),
    prisma.platformAuditLog.create({ data: {
      platformUserId: actor.platformUserId, action: isActive ? "platform.offer.activate" : "platform.offer.deactivate", entityType: "offer", entityId: id,
      before: { isActive: before.isActive }, after: { isActive, name: before.name }, ip: actor.ip, requestId: actor.requestId,
    } }),
  ]);
  return { id, isActive };
}

export async function listRedemptions(offerId: string) {
  const rows = await prisma.offerRedemption.findMany({
    where: { offerId }, orderBy: { createdAt: "desc" }, take: 200,
    include: { tenant: { select: { id: true, slug: true, name: true } } },
  });
  return rows.map((r) => ({ id: r.id, tenant: r.tenant, source: r.source, status: r.status, monthsUsed: r.monthsUsed, discountTotal: r.discountTotal.toString(), createdAt: r.createdAt }));
}

export async function revokeRedemption(id: string, actor: OfferActor) {
  const r = await prisma.offerRedemption.findUnique({ where: { id } });
  if (!r) throw new AppError(404, "ERR_REDEMPTION_NOT_FOUND", "Not Found", "Redemption not found.");
  if (r.status === "REVOKED") return { id, status: "REVOKED" as const };
  await prisma.$transaction([
    prisma.offerRedemption.update({ where: { id }, data: { status: "REVOKED" } }),
    prisma.platformAuditLog.create({ data: { platformUserId: actor.platformUserId, tenantId: r.tenantId, action: "platform.offer.revoke", entityType: "offer_redemption", entityId: id, before: { status: r.status }, after: { status: "REVOKED" }, ip: actor.ip, requestId: actor.requestId } }),
  ]);
  return { id, status: "REVOKED" as const };
}

/** টেন্যান্টের জন্য: নিজের অফার + এখন পাওয়া যাবে এমন স্বয়ংক্রিয় অফার (কোড সহ কিছু প্রকাশ হয় না) */
export async function workspaceOffers(tenantId: string) {
  const now = new Date();
  const subscription = await prisma.subscription.findFirst({ where: { tenantId, status: { in: ["TRIALING", "ACTIVE", "PAST_DUE"] } }, orderBy: { createdAt: "desc" }, select: { id: true, planId: true } });
  if (!subscription) return { applied: [], available: [] };
  const applied = await prisma.offerRedemption.findMany({
    where: { tenantId, subscriptionId: subscription.id, status: { in: ["ACTIVE", "EXHAUSTED"] } }, orderBy: { createdAt: "desc" },
    include: { offer: { select: { name: true, description: true, type: true, value: true, duration: true, durationMonths: true, endsAt: true } } },
  });
  const claimed = new Set(applied.map((r) => r.offerId));
  const autos = await prisma.offer.findMany({
    where: { autoApply: true, isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    include: { plans: true },
  });
  const available = autos.filter((o) => !claimed.has(o.id) && !inactiveReason(o, subscription.planId, now))
    .map((o) => ({ id: o.id, name: o.name, description: o.description, type: o.type, value: o.value.toString(), duration: o.duration, durationMonths: o.durationMonths, endsAt: o.endsAt }));
  return {
    applied: applied.map((r) => ({ id: r.id, status: r.status, monthsUsed: r.monthsUsed, discountTotal: r.discountTotal.toString(), ...r.offer, value: r.offer.value.toString() })),
    available,
  };
}
