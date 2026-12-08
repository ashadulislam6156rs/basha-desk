import type { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { paginationMeta, type ListQuery } from "../../common/list-query.js";

type Tx = Prisma.TransactionClient;

const select = {
  id: true, action: true, entityType: true, entityId: true, actorKind: true, before: true, after: true, ip: true, requestId: true, createdAt: true,
  user: { select: { id: true, name: true } },
} satisfies Prisma.AuditLogSelect;

type Row = Prisma.AuditLogGetPayload<{ select: typeof select }>;

const SENSITIVE = /password|passwd|token|secret|otp|authorization|nid(?!_?last4)/i;

/** before/after এ গোপন তথ্যের (password/token/NID…) মান `[hidden]` করে — লগ দেখার অধিকারেও তা খোলা হয় না। */
function redact(value: Prisma.JsonValue | null): Prisma.JsonValue | null {
  if (Array.isArray(value)) return value.map((v) => redact(v)) as Prisma.JsonValue;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SENSITIVE.test(k) ? "[hidden]" : redact(v as Prisma.JsonValue)])) as Prisma.JsonObject;
  }
  return value;
}

const present = (r: Row, detail: boolean) => ({
  id: r.id, action: r.action, entityType: r.entityType, entityId: r.entityId, actorKind: r.actorKind, user: r.user, ip: r.ip, requestId: r.requestId, createdAt: r.createdAt,
  ...(detail ? { before: redact(r.before), after: redact(r.after) } : {}),
});

export type AuditFilter = { userId?: string; actorKind?: "USER" | "SYSTEM" | "SUPPORT"; action?: string; entityType?: string; entityId?: string; from?: Date; to?: Date };

export async function listAuditLogs(tx: Tx, tenantId: string, query: ListQuery, filter: AuditFilter) {
  if (filter.from && filter.to && filter.from > filter.to) throw new AppError(422, "ERR_INVALID_DATE_RANGE", "Validation Error", "The start date must be before the end date.");
  const where: Prisma.AuditLogWhereInput = {
    tenantId,
    ...(filter.userId ? { userId: filter.userId } : {}),
    ...(filter.actorKind ? { actorKind: filter.actorKind } : {}),
    ...(filter.action ? { action: { contains: filter.action, mode: "insensitive" } } : {}),
    ...(filter.entityType ? { entityType: filter.entityType } : {}),
    ...(filter.entityId ? { entityId: filter.entityId } : {}),
    ...(filter.from || filter.to ? { createdAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lt: new Date(filter.to.getTime() + 86_400_000) } : {}) } } : {}),
    ...(query.search ? { OR: [{ action: { contains: query.search, mode: "insensitive" } }, { entityType: { contains: query.search, mode: "insensitive" } }, { entityId: { contains: query.search, mode: "insensitive" } }, { user: { is: { name: { contains: query.search, mode: "insensitive" } } } }] } : {}),
  };
  const [total, rows] = await Promise.all([
    tx.auditLog.count({ where }),
    tx.auditLog.findMany({ where, orderBy: [{ [query.sort]: query.order }, { id: "desc" }], skip: query.skip, take: query.take, select }),
  ]);
  return { items: rows.map((r) => present(r, false)), meta: paginationMeta(query.page, query.pageSize, total) };
}

export async function getAuditLog(tx: Tx, tenantId: string, id: string) {
  const row = await tx.auditLog.findFirst({ where: { id, tenantId }, select });
  if (!row) throw new AppError(404, "ERR_AUDIT_NOT_FOUND", "Not Found", "Audit log entry not found.");
  return present(row, true);
}

/** একটি জিনিসের (invoice/agreement/…) পুরো ইতিহাস, পুরনো থেকে নতুন, before/after সহ। */
export async function entityHistory(tx: Tx, tenantId: string, entityType: string, entityId: string) {
  const rows = await tx.auditLog.findMany({ where: { tenantId, entityType, entityId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 500, select });
  return rows.map((r) => present(r, true));
}

/** Filter dropdown এর জন্য: কোন কোন action/entity ধরন আছে। */
export async function auditFacets(tx: Tx, tenantId: string) {
  const [actions, entityTypes] = await Promise.all([
    tx.auditLog.groupBy({ by: ["action"], where: { tenantId }, orderBy: { action: "asc" } }),
    tx.auditLog.groupBy({ by: ["entityType"], where: { tenantId }, orderBy: { entityType: "asc" } }),
  ]);
  return { actions: actions.map((a) => a.action), entityTypes: entityTypes.map((e) => e.entityType) };
}
