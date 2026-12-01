// DB test helpers: আসল DB তে app role (basha_app) দিয়ে চলে, প্রতিটি কেস rollback হয়।
import type { Prisma } from "@prisma/client";
import { prisma } from "../../src/db/prisma.js";
import type { TenantActor } from "../../src/common/tenant-actor.js";

export type Tx = Prisma.TransactionClient;
export { prisma };

class Rollback extends Error {}

/** fn চালিয়ে transaction rollback করে; fn এর return ফেরত দেয়। fn এর error হুবহু ছুড়ে দেয়। */
export async function inRollback<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  let result: T | undefined;
  try {
    await prisma.$transaction(
      async (tx) => {
        result = await fn(tx);
        throw new Rollback();
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  return result as T;
}

export const asTenant = (tx: Tx, tenantId: string | null) =>
  tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId ?? ""}, true)`;

export const suffix = () => Math.random().toString(36).slice(2, 8);

/**
 * একটা READY tenant + subscription + Owner (সব property) + Manager (কোনো property নেই)।
 * Tenant context সেট করা অবস্থায় ফেরে।
 */
export async function tenantFixture(
  tx: Tx,
  opts: { planCode?: string; trialEndsAt?: Date } = {},
) {
  const s = suffix();
  const tenant = await tx.tenant.create({ data: { slug: `t-${s}`, name: `Tenant ${s}`, status: "READY" } });
  const plan = await tx.plan.findUniqueOrThrow({ where: { code: opts.planCode ?? "STARTER" } });
  const trialEndsAt = opts.trialEndsAt ?? new Date(Date.now() + 365 * 24 * 3600 * 1000);
  await tx.subscription.create({
    data: { tenantId: tenant.id, planId: plan.id, status: "TRIALING", trialEndsAt, currentPeriodStart: new Date(), currentPeriodEnd: trialEndsAt },
  });
  await asTenant(tx, tenant.id);

  const roles = await tx.role.findMany({ where: { tenantId: null, isSystem: true, code: { in: ["OWNER", "MANAGER"] } } });
  const roleId = (code: string) => roles.find((r) => r.code === code)!.id;

  const makeActor = async (code: "OWNER" | "MANAGER", scopeAll: boolean): Promise<TenantActor> => {
    const user = await tx.user.create({ data: { tenantId: tenant.id, kind: "STAFF", name: code, email: `${code.toLowerCase()}-${s}@it.test` } });
    const membership = await tx.membership.create({ data: { tenantId: tenant.id, userId: user.id, roleId: roleId(code), scopeAll } });
    return {
      tenantId: tenant.id,
      timezone: tenant.timezone,
      userId: user.id,
      membershipId: membership.id,
      roleCode: code,
      scope: scopeAll ? { all: true } : { all: false, ids: [] },
      requestId: `test-${s}`,
    };
  };

  return { tenant, owner: await makeActor("OWNER", true), manager: await makeActor("MANAGER", false) };
}
