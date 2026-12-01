import type { Prisma } from "@prisma/client";
import type { TenantActor } from "./tenant-actor.js";

/** লগইন করা staff ছাড়া চলা কাজ (background job)। */
export type SystemActor = { tenantId: string; system: true; requestId?: string };

export const systemActor = (tenantId: string, requestId?: string): SystemActor => ({ tenantId, system: true, requestId });

/** Tenant audit log (append-only)। একই transaction এ লিখুন যাতে পরিবর্তন আর audit একসাথে commit হয়। */
export async function writeAudit(
  tx: Prisma.TransactionClient,
  actor: TenantActor | SystemActor,
  action: string,
  entityType: string,
  entityId: string,
  changes: { before?: Prisma.InputJsonObject; after?: Prisma.InputJsonObject } = {},
) {
  const isSystem = "system" in actor;
  await tx.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: isSystem ? null : actor.userId,
      actorKind: isSystem ? "SYSTEM" : "USER",
      action,
      entityType,
      entityId,
      before: changes.before,
      after: changes.after ?? {},
      ip: isSystem ? null : actor.ip,
      requestId: actor.requestId ?? null,
    },
  });
}
