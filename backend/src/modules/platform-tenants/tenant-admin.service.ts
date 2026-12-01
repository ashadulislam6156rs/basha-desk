import { Prisma, type TenantStatus } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { type ListQuery, paginationMeta } from "../../common/list-query.js";
import { env } from "../../config/env.js";
import { prisma } from "../../db/prisma.js";
import { countTenantUsage } from "../platform-billing/entitlement.service.js";
import { accessState, limitViolations } from "../platform-billing/subscription-lifecycle.js";
import { createOwnerSetupInvite } from "./provisioning.service.js";

export type PlatformActor = { platformUserId: string; ip?: string; requestId: string };

const LIVE_SUBSCRIPTION: Prisma.SubscriptionWhereInput = { status: { in: ["TRIALING", "ACTIVE", "PAST_DUE"] } };

function auditData(
  actor: PlatformActor,
  tenantId: string,
  action: string,
  before: Prisma.InputJsonObject | undefined,
  after: Prisma.InputJsonObject,
): Prisma.PlatformAuditLogUncheckedCreateInput {
  return {
    platformUserId: actor.platformUserId,
    tenantId,
    action,
    entityType: "tenant",
    entityId: tenantId,
    before,
    after,
    ip: actor.ip,
    requestId: actor.requestId,
  };
}

async function setTenantContext(tx: Prisma.TransactionClient, tenantId: string) {
  await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
}

export async function listTenants(
  query: ListQuery,
  filters: { status?: TenantStatus; planCode?: string },
) {
  const where: Prisma.TenantWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.planCode ? { subscriptions: { some: { ...LIVE_SUBSCRIPTION, plan: { code: filters.planCode } } } } : {}),
    ...(query.search
      ? { OR: [{ name: { contains: query.search, mode: "insensitive" } }, { slug: { contains: query.search } }] }
      : {}),
  };
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.TenantOrderByWithRelationInput[];
  const [tenants, total] = await prisma.$transaction([
    prisma.tenant.findMany({
      where,
      orderBy,
      skip: query.skip,
      take: query.take,
      select: {
        id: true,
        slug: true,
        name: true,
        status: true,
        createdAt: true,
        subscriptions: {
          where: LIVE_SUBSCRIPTION,
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true, trialEndsAt: true, currentPeriodEnd: true, plan: { select: { code: true, nameEn: true } } },
        },
      },
    }),
    prisma.tenant.count({ where }),
  ]);
  return {
    data: tenants.map(({ subscriptions, ...tenant }) => ({ ...tenant, subscription: subscriptions[0] ?? null })),
    meta: paginationMeta(query.page, query.pageSize, total),
  };
}

export async function getTenantDetail(tenantId: string) {
  return prisma.$transaction(async (tx) => {
    await setTenantContext(tx, tenantId);
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      include: {
        tenantDomains: { select: { id: true, hostname: true, type: true, isPrimary: true, isActive: true, verificationStatus: true, sslStatus: true } },
        subscriptions: {
          orderBy: { createdAt: "desc" },
          take: 5,
          include: { plan: { include: { planEntitlementsByPlan: { select: { key: true, valueInt: true, valueBool: true, isUnlimited: true } } } } },
        },
      },
    });
    if (!tenant) throw new AppError(404, "ERR_TENANT_NOT_FOUND", "Not Found", "Tenant not found.");

    const [usage, owner] = await Promise.all([
      countTenantUsage(tx, tenantId),
      tenant.ownerUserId
        ? tx.user.findUnique({
            where: { id: tenant.ownerUserId },
            select: { id: true, name: true, email: true, phone: true, lastLoginAt: true, passwordHash: true },
          })
        : null,
    ]);
    const live = tenant.subscriptions.find((s) => s.status !== "CANCELLED") ?? null;
    const { subscriptions, tenantDomains, ...profile } = tenant;
    return {
      tenant: profile,
      domains: tenantDomains,
      owner: owner
        ? { id: owner.id, name: owner.name, email: owner.email, phone: owner.phone, lastLoginAt: owner.lastLoginAt, accountSetupPending: owner.passwordHash === null }
        : null,
      subscription: live
        ? {
            id: live.id,
            status: live.status,
            trialEndsAt: live.trialEndsAt,
            currentPeriodStart: live.currentPeriodStart,
            currentPeriodEnd: live.currentPeriodEnd,
            plan: { code: live.plan.code, nameEn: live.plan.nameEn, nameBn: live.plan.nameBn, priceMonthly: live.plan.priceMonthly },
            entitlements: live.plan.planEntitlementsByPlan,
            access: accessState({ ...live, status: live.status as "TRIALING" | "ACTIVE" | "PAST_DUE" }, new Date(), env.TENANT_GRACE_DAYS),
          }
        : null,
      usage,
    };
  });
}

export async function suspendTenant(tenantId: string, reason: string, actor: PlatformActor) {
  return prisma.$transaction(async (tx) => {
    await setTenantContext(tx, tenantId);
    const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, select: { status: true } });
    if (!tenant) throw new AppError(404, "ERR_TENANT_NOT_FOUND", "Not Found", "Tenant not found.");
    if (tenant.status !== "READY") {
      throw new AppError(409, "ERR_TENANT_STATE", "Conflict", `Only READY workspaces can be suspended (current: ${tenant.status}).`);
    }
    const now = new Date();
    const updated = await tx.tenant.update({
      where: { id: tenantId },
      data: { status: "SUSPENDED", statusReason: reason, suspendedAt: now },
      select: { id: true, slug: true, status: true, statusReason: true, suspendedAt: true },
    });
    // চলমান সব staff/renter session বাতিল (tenant-context ও আটকায়, এটা অতিরিক্ত নিরাপত্তা)
    await tx.session.updateMany({ where: { tenantId, revokedAt: null }, data: { revokedAt: now } });
    await tx.platformAuditLog.create({ data: auditData(actor, tenantId, "platform.tenant.suspend", { status: tenant.status }, { status: "SUSPENDED", reason }) });
    return updated;
  });
}

export async function reactivateTenant(tenantId: string, actor: PlatformActor) {
  return prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, select: { status: true, statusReason: true } });
    if (!tenant) throw new AppError(404, "ERR_TENANT_NOT_FOUND", "Not Found", "Tenant not found.");
    if (tenant.status !== "SUSPENDED") {
      throw new AppError(409, "ERR_TENANT_STATE", "Conflict", `Only SUSPENDED workspaces can be reactivated (current: ${tenant.status}).`);
    }
    const updated = await tx.tenant.update({
      where: { id: tenantId },
      data: { status: "READY", statusReason: null, suspendedAt: null },
      select: { id: true, slug: true, status: true },
    });
    await tx.platformAuditLog.create({
      data: auditData(actor, tenantId, "platform.tenant.reactivate", { status: tenant.status, reason: tenant.statusReason }, { status: "READY" }),
    });
    return updated;
  });
}

/** Upgrade/downgrade: বর্তমান ব্যবহার নতুন প্ল্যানের লিমিটে না ধরলে 409 + কোন লিমিট ভাঙছে তার তালিকা। */
export async function changeTenantPlan(tenantId: string, planCode: string, actor: PlatformActor) {
  return prisma.$transaction(async (tx) => {
    await setTenantContext(tx, tenantId);
    const subscription = await tx.subscription.findFirst({
      where: { tenantId, ...LIVE_SUBSCRIPTION },
      orderBy: { createdAt: "desc" },
      include: { plan: { select: { code: true } } },
    });
    if (!subscription) {
      throw new AppError(409, "ERR_SUBSCRIPTION_INACTIVE", "Conflict", "This tenant has no live subscription.");
    }
    const plan = await tx.plan.findUnique({ where: { code: planCode }, include: { planEntitlementsByPlan: true } });
    if (!plan?.isActive) throw new AppError(404, "ERR_PLAN_NOT_FOUND", "Not Found", "The selected plan is unavailable.");
    if (plan.id === subscription.planId) {
      throw new AppError(409, "ERR_PLAN_UNCHANGED", "Conflict", "The tenant is already on this plan.");
    }

    const usage = await countTenantUsage(tx, tenantId);
    const violations = limitViolations(usage, plan.planEntitlementsByPlan);
    if (violations.length > 0) {
      const list = violations.map((v) => `${v.key}: ${v.used} used > ${v.limit} allowed`).join("; ");
      throw new AppError(409, "ERR_DOWNGRADE_LIMIT", "Conflict", `Current usage exceeds the ${plan.code} plan. ${list}`);
    }

    const updated = await tx.subscription.update({
      where: { id: subscription.id },
      data: { planId: plan.id },
      select: { id: true, status: true, trialEndsAt: true, currentPeriodEnd: true },
    });
    await tx.platformAuditLog.create({
      data: auditData(actor, tenantId, "platform.tenant.plan_change", { planCode: subscription.plan.code }, { planCode: plan.code }),
    });
    return { subscription: { ...updated, planCode: plan.code }, usage };
  });
}

/** Owner এখনো পাসওয়ার্ড সেট না করলে নতুন setup লিংক (পুরনোটা বাতিল)। */
export async function regenerateOwnerSetup(tenantId: string, actor: PlatformActor) {
  return prisma.$transaction(async (tx) => {
    await setTenantContext(tx, tenantId);
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: { ownerUserId: true, tenantDomains: { where: { isPrimary: true, isActive: true }, select: { hostname: true }, take: 1 } },
    });
    if (!tenant?.ownerUserId) throw new AppError(404, "ERR_TENANT_NOT_FOUND", "Not Found", "Tenant or owner not found.");
    const owner = await tx.user.findUniqueOrThrow({
      where: { id: tenant.ownerUserId },
      select: { id: true, email: true, phone: true, passwordHash: true },
    });
    if (owner.passwordHash !== null) {
      throw new AppError(409, "ERR_OWNER_ALREADY_SETUP", "Conflict", "The owner has already set a password.");
    }
    const hostname = tenant.tenantDomains[0]?.hostname;
    if (!hostname) throw new AppError(409, "ERR_TENANT_NO_DOMAIN", "Conflict", "The tenant has no active primary domain.");
    const setup = await createOwnerSetupInvite(tx, tenantId, hostname, owner);
    await tx.platformAuditLog.create({
      data: auditData(actor, tenantId, "platform.tenant.owner_setup_link", undefined, { expiresAt: setup.expiresAt.toISOString() }),
    });
    return setup;
  });
}

/** Active Owner account-এর password reset করার one-time link (১ ঘণ্টা)। */
export async function createOwnerPasswordResetLink(tenantId: string, actor: PlatformActor) {
  return prisma.$transaction(async (tx) => {
    await setTenantContext(tx, tenantId);
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: { ownerUserId: true, tenantDomains: { where: { isPrimary: true, isActive: true }, select: { hostname: true }, take: 1 } },
    });
    if (!tenant?.ownerUserId) throw new AppError(404, "ERR_TENANT_NOT_FOUND", "Not Found", "Tenant or owner not found.");
    const owner = await tx.user.findUniqueOrThrow({
      where: { id: tenant.ownerUserId },
      select: { id: true, email: true, phone: true, passwordHash: true },
    });
    if (owner.passwordHash === null) {
      throw new AppError(409, "ERR_OWNER_SETUP_PENDING", "Conflict", "The owner has not set a password yet. Create an owner setup link instead.");
    }
    const hostname = tenant.tenantDomains[0]?.hostname;
    if (!hostname) throw new AppError(409, "ERR_TENANT_NO_DOMAIN", "Conflict", "This tenant has no active primary domain.");
    const reset = await createOwnerSetupInvite(tx, tenantId, hostname, owner, 1);
    await tx.platformAuditLog.create({
      data: auditData(actor, tenantId, "platform.tenant.owner_password_reset_link", undefined, { expiresAt: reset.expiresAt.toISOString() }),
    });
    return reset;
  });
}
