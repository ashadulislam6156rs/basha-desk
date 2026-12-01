import type { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { env } from "../../config/env.js";
import { accessState } from "./subscription-lifecycle.js";

type Tx = Prisma.TransactionClient;

/** Limit keys counted against current usage (create flows must call assertWithinLimit). */
export type LimitKey = "max_properties" | "max_spaces" | "max_staff_users" | "sms_monthly";
/** On/off features gated by plan. */
export type FeatureKey = "custom_domain" | "data_import" | "ai_assistant";

export type TenantPlan = {
  subscriptionId: string;
  status: "TRIALING" | "ACTIVE" | "PAST_DUE";
  planCode: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  entitlements: Map<string, { valueInt: number | null; valueBool: boolean | null; isUnlimited: boolean }>;
};

/**
 * Loads the tenant's live subscription and plan entitlements.
 * Blocks writes when there is no usable subscription, or the trial/paid period
 * plus TENANT_GRACE_DAYS has ended.
 * (Read-only screens should keep working; only call this from create/upgrade flows.)
 */
export async function getTenantPlan(tx: Tx, tenantId: string, now = new Date()): Promise<TenantPlan> {
  const subscription = await tx.subscription.findFirst({
    where: { tenantId, status: { in: ["TRIALING", "ACTIVE", "PAST_DUE"] } },
    orderBy: { createdAt: "desc" },
    include: { plan: { include: { planEntitlementsByPlan: true } } },
  });
  if (!subscription) {
    throw new AppError(
      402,
      "ERR_SUBSCRIPTION_INACTIVE",
      "Subscription Required",
      "This workspace has no active subscription.",
    );
  }
  const status = subscription.status as TenantPlan["status"];
  // Grace চলাকালীন পুরো ব্যবহার চালু; grace শেষে (daily job suspend করার আগেও) নতুন ডাটা বন্ধ
  const access = accessState({ ...subscription, status }, now, env.TENANT_GRACE_DAYS);
  if (access.state === "expired") {
    throw new AppError(
      402,
      status === "TRIALING" ? "ERR_TRIAL_EXPIRED" : "ERR_SUBSCRIPTION_EXPIRED",
      status === "TRIALING" ? "Trial Expired" : "Subscription Expired",
      "The subscription period and grace period have ended. Renew the plan to keep adding data.",
    );
  }

  return {
    subscriptionId: subscription.id,
    status,
    planCode: subscription.plan.code,
    trialEndsAt: subscription.trialEndsAt,
    currentPeriodEnd: subscription.currentPeriodEnd,
    entitlements: new Map(
      subscription.plan.planEntitlementsByPlan.map((e) => [
        e.key,
        { valueInt: e.valueInt, valueBool: e.valueBool, isUnlimited: e.isUnlimited },
      ]),
    ),
  };
}

/**
 * Throws 403 when adding `adding` more items would exceed the plan limit.
 * Takes a transaction-scoped advisory lock per (tenant, key) so two concurrent
 * creates cannot both pass the check; the caller must count usage *after* this
 * call, inside the same transaction, and pass it via `countUsage`.
 */
export async function assertWithinLimit(
  tx: Tx,
  tenantId: string,
  key: LimitKey,
  countUsage: () => Promise<number>,
  adding = 1,
) {
  const plan = await getTenantPlan(tx, tenantId);
  const entitlement = plan.entitlements.get(key);
  if (entitlement?.isUnlimited) return;

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${tenantId}:${key}`}, 0))`;
  const limit = entitlement?.valueInt ?? 0;
  const used = await countUsage();
  if (used + adding > limit) {
    throw new AppError(
      403,
      "ERR_PLAN_LIMIT_REACHED",
      "Plan Limit Reached",
      `Your ${plan.planCode} plan allows ${limit} for ${key}; ${used} already used. Upgrade to add more.`,
    );
  }
}

/** Live usage for count-based limits (archived/deleted items don't count; spaces of an
 * archived property don't count either). Used by create/restore flows, plan-change
 * downgrade checks and the platform tenant detail screen. */
export async function countTenantUsage(tx: Tx, tenantId: string) {
  const [properties, spaces, staffUsers] = await Promise.all([
    tx.property.count({ where: { tenantId, isArchived: false, deletedAt: null } }),
    tx.space.count({
      where: { tenantId, isArchived: false, deletedAt: null, property: { isArchived: false, deletedAt: null } },
    }),
    tx.membership.count({ where: { tenantId, isActive: true, user: { kind: "STAFF", isActive: true } } }),
  ]);
  return { max_properties: properties, max_spaces: spaces, max_staff_users: staffUsers };
}

/** Throws 403 when the plan does not include the feature. */
export async function assertFeature(tx: Tx, tenantId: string, key: FeatureKey) {
  const plan = await getTenantPlan(tx, tenantId);
  if (!plan.entitlements.get(key)?.valueBool) {
    throw new AppError(
      403,
      "ERR_PLAN_FEATURE_UNAVAILABLE",
      "Feature Not In Plan",
      `The ${plan.planCode} plan does not include ${key}.`,
    );
  }
}
