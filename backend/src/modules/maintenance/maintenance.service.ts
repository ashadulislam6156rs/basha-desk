import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { paginationMeta, type ListQuery } from "../../common/list-query.js";
import { presentDocument, resolveStoredFile, storeDocument } from "../documents/documents.storage.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";

type Tx = Prisma.TransactionClient;
type Status = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";

// CLOSED চূড়ান্ত; RESOLVED থেকে আবার খোলা যায় (reopen)
const TRANSITIONS: Record<Status, readonly Status[]> = {
  OPEN: ["IN_PROGRESS", "RESOLVED"],
  IN_PROGRESS: ["OPEN", "RESOLVED"],
  RESOLVED: ["IN_PROGRESS", "CLOSED"],
  CLOSED: [],
};

const requestSelect = {
  id: true, title: true, description: true, priority: true, status: true, resolvedAt: true, closedAt: true, createdAt: true, updatedAt: true, propertyId: true,
  property: { select: { id: true, name: true } },
  space: { select: { id: true, code: true } },
  renter: { select: { id: true, fullName: true } },
  createdByUser: { select: { id: true, name: true } },
  assignedTo: { select: { id: true, name: true } },
  _count: { select: { maintenanceCommentsByRequest: true, maintenanceAttachmentsByRequest: true } },
} satisfies Prisma.MaintenanceRequestSelect;

type Row = Prisma.MaintenanceRequestGetPayload<{ select: typeof requestSelect }>;
const present = ({ _count, ...r }: Row) => ({ ...r, commentCount: _count.maintenanceCommentsByRequest, attachmentCount: _count.maintenanceAttachmentsByRequest });

const PRIORITY_ORDER = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as const;

export async function listMaintenance(
  tx: Tx,
  actor: TenantActor,
  query: ListQuery,
  filter: { propertyId?: string; spaceId?: string; renterId?: string; assignedToId?: string; status?: Status; priority?: keyof typeof PRIORITY_ORDER; active?: boolean },
) {
  const scoped = scopedPropertyIds(actor.scope);
  const where: Prisma.MaintenanceRequestWhereInput = {
    tenantId: actor.tenantId,
    ...(scoped ? { propertyId: scoped } : {}),
    ...(filter.propertyId ? { propertyId: filter.propertyId } : {}),
    ...(filter.spaceId ? { spaceId: filter.spaceId } : {}),
    ...(filter.renterId ? { renterId: filter.renterId } : {}),
    ...(filter.assignedToId ? { assignedToId: filter.assignedToId } : {}),
    ...(filter.status ? { status: filter.status } : filter.active === true ? { status: { in: ["OPEN", "IN_PROGRESS"] } } : filter.active === false ? { status: { in: ["RESOLVED", "CLOSED"] } } : {}),
    ...(filter.priority ? { priority: filter.priority } : {}),
    ...(query.search ? { OR: [{ title: { contains: query.search, mode: "insensitive" } }, { description: { contains: query.search, mode: "insensitive" } }] } : {}),
  };
  const [total, rows, grouped] = await Promise.all([
    tx.maintenanceRequest.count({ where }),
    tx.maintenanceRequest.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take, select: requestSelect }),
    tx.maintenanceRequest.groupBy({ by: ["status"], where: { ...where, status: undefined }, _count: { _all: true } }),
  ]);
  const counts = { OPEN: 0, IN_PROGRESS: 0, RESOLVED: 0, CLOSED: 0 };
  for (const g of grouped) counts[g.status] = g._count._all;
  return { items: rows.map(present), meta: { ...paginationMeta(query.page, query.pageSize, total), statusCounts: counts } };
}

async function findScoped(tx: Tx, actor: TenantActor, id: string) {
  const r = await tx.maintenanceRequest.findFirst({ where: { id, tenantId: actor.tenantId }, select: requestSelect });
  if (!r || !canAccessProperty(actor.scope, r.propertyId)) throw new AppError(404, "ERR_MAINTENANCE_NOT_FOUND", "Not Found", "Maintenance request not found.");
  return r;
}

export async function getMaintenance(tx: Tx, actor: TenantActor, id: string) {
  const r = await findScoped(tx, actor, id);
  const comments = await tx.maintenanceComment.findMany({
    where: { tenantId: actor.tenantId, requestId: id },
    orderBy: { createdAt: "asc" },
    select: { id: true, body: true, createdAt: true, author: { select: { id: true, name: true } } },
  });
  return { ...present(r), comments };
}

export async function createMaintenance(
  tx: Tx,
  actor: TenantActor,
  input: { propertyId: string; spaceId?: string | null; renterId?: string | null; title: string; description: string; priority: keyof typeof PRIORITY_ORDER },
) {
  const property = await tx.property.findFirst({ where: { id: input.propertyId, tenantId: actor.tenantId }, select: { id: true } });
  if (!property || !canAccessProperty(actor.scope, input.propertyId)) throw new AppError(404, "ERR_PROPERTY_NOT_FOUND", "Not Found", "Property not found.");
  if (input.spaceId) {
    const space = await tx.space.findFirst({ where: { id: input.spaceId, tenantId: actor.tenantId, propertyId: input.propertyId }, select: { id: true } });
    if (!space) throw new AppError(422, "ERR_SPACE_INVALID", "Validation Error", "This space does not belong to the property.");
  }
  if (input.renterId) {
    const renter = await tx.renter.findFirst({ where: { id: input.renterId, tenantId: actor.tenantId }, select: { id: true } });
    if (!renter) throw new AppError(422, "ERR_RENTER_INVALID", "Validation Error", "Renter not found.");
  }
  const r = await tx.maintenanceRequest.create({
    data: { tenantId: actor.tenantId, propertyId: input.propertyId, spaceId: input.spaceId ?? null, renterId: input.renterId ?? null, createdByUserId: actor.userId, title: input.title, description: input.description, priority: input.priority },
    select: { id: true },
  });
  await writeAudit(tx, actor, "maintenance.create", "maintenance_request", r.id, { after: { title: input.title, priority: input.priority, propertyId: input.propertyId } });
  return getMaintenance(tx, actor, r.id);
}

export async function updateMaintenance(tx: Tx, actor: TenantActor, id: string, input: { title?: string; description?: string; priority?: keyof typeof PRIORITY_ORDER }) {
  const before = await findScoped(tx, actor, id);
  if (before.status === "CLOSED") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "A closed request cannot be edited.");
  await tx.maintenanceRequest.update({ where: { id }, data: input });
  await writeAudit(tx, actor, "maintenance.update", "maintenance_request", id, { before: { title: before.title, priority: before.priority }, after: input });
  return getMaintenance(tx, actor, id);
}

export async function changeMaintenanceStatus(tx: Tx, actor: TenantActor, id: string, input: { status: Status; note?: string }) {
  const before = await findScoped(tx, actor, id);
  if (!TRANSITIONS[before.status].includes(input.status)) {
    throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", `Cannot move a ${before.status} request to ${input.status}.`);
  }
  const now = new Date();
  await tx.maintenanceRequest.update({
    where: { id },
    data: {
      status: input.status,
      resolvedAt: input.status === "RESOLVED" ? now : input.status === "CLOSED" ? before.resolvedAt ?? now : null,
      closedAt: input.status === "CLOSED" ? now : null,
    },
  });
  if (input.note) await tx.maintenanceComment.create({ data: { tenantId: actor.tenantId, requestId: id, authorUserId: actor.userId, body: input.note } });
  await writeAudit(tx, actor, "maintenance.status", "maintenance_request", id, { before: { status: before.status }, after: { status: input.status } });
  return getMaintenance(tx, actor, id);
}

export async function assignMaintenance(tx: Tx, actor: TenantActor, id: string, input: { assignedToId: string | null }) {
  const before = await findScoped(tx, actor, id);
  if (before.status === "CLOSED") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "A closed request cannot be reassigned.");
  if (input.assignedToId) {
    // assignee সক্রিয় সদস্য হতে হবে এবং এই property তে তার প্রবেশাধিকার থাকতে হবে
    const m = await tx.membership.findFirst({
      where: { tenantId: actor.tenantId, userId: input.assignedToId, isActive: true, OR: [{ scopeAll: true }, { membershipPropertyScopesByMembership: { some: { propertyId: before.propertyId } } }] },
      select: { id: true },
    });
    if (!m) throw new AppError(422, "ERR_ASSIGNEE_INVALID", "Validation Error", "This user cannot be assigned to this property.");
  }
  await tx.maintenanceRequest.update({
    where: { id },
    data: { assignedToId: input.assignedToId, ...(input.assignedToId && before.status === "OPEN" ? { status: "IN_PROGRESS" as const } : {}) },
  });
  await writeAudit(tx, actor, "maintenance.assign", "maintenance_request", id, { before: { assignedToId: before.assignedTo?.id ?? null }, after: { assignedToId: input.assignedToId } });
  return getMaintenance(tx, actor, id);
}

export async function addMaintenanceComment(tx: Tx, actor: TenantActor, id: string, input: { body: string }) {
  const r = await findScoped(tx, actor, id);
  if (r.status === "CLOSED") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "A closed request cannot be commented on.");
  await tx.maintenanceComment.create({ data: { tenantId: actor.tenantId, requestId: id, authorUserId: actor.userId, body: input.body } });
  return getMaintenance(tx, actor, id);
}

/** শুধু নতুন (OPEN), মন্তব্যহীন request মোছা যায়; অন্যথায় CLOSED করুন। */
export async function deleteMaintenance(tx: Tx, actor: TenantActor, id: string) {
  const r = await findScoped(tx, actor, id);
  if (r.status !== "OPEN" || r._count.maintenanceCommentsByRequest > 0 || r._count.maintenanceAttachmentsByRequest > 0) throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "Only an untouched open request can be deleted. Close it instead.");
  await tx.maintenanceRequest.delete({ where: { id } });
  await writeAudit(tx, actor, "maintenance.delete", "maintenance_request", id, { before: { title: r.title } });
  return undefined;
}

// ------------------------------------------------------------------ attachments (document)

const MAX_ATTACHMENTS = 10;
const docSelect = { id: true, storageKey: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true, deletedAt: true } as const;

export async function listMaintenanceAttachments(tx: Tx, actor: TenantActor, id: string) {
  await findScoped(tx, actor, id);
  const rows = await tx.maintenanceAttachment.findMany({ where: { tenantId: actor.tenantId, requestId: id, document: { deletedAt: null } }, orderBy: { document: { createdAt: "asc" } }, select: { id: true, document: { select: docSelect } } });
  return rows.map((r) => ({ id: r.id, document: presentDocument(r.document) }));
}

export async function addMaintenanceAttachment(tx: Tx, actor: TenantActor, id: string, file: { name: string; mime: string; body: Buffer }) {
  const r = await findScoped(tx, actor, id);
  if (r.status === "CLOSED") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "A closed request cannot take attachments.");
  if (r._count.maintenanceAttachmentsByRequest >= MAX_ATTACHMENTS) throw new AppError(422, "ERR_ATTACHMENT_LIMIT", "Validation Error", `A request can have at most ${MAX_ATTACHMENTS} attachments.`);
  const { doc } = await storeDocument(tx, actor, { folder: "maintenance", name: file.name, mime: file.mime, body: file.body });
  const link = await tx.maintenanceAttachment.create({ data: { tenantId: actor.tenantId, requestId: id, documentId: doc.id }, select: { id: true } });
  await writeAudit(tx, actor, "maintenance.attachment.add", "maintenance_request", id, { after: { attachmentId: link.id, name: doc.originalName } });
  return { id: link.id, document: presentDocument(doc) };
}

export async function getMaintenanceAttachment(tx: Tx, actor: TenantActor, id: string, attachmentId: string) {
  await findScoped(tx, actor, id);
  const row = await tx.maintenanceAttachment.findFirst({ where: { id: attachmentId, tenantId: actor.tenantId, requestId: id, document: { deletedAt: null } }, select: { document: { select: docSelect } } });
  if (!row) throw new AppError(404, "ERR_DOCUMENT_NOT_FOUND", "Not Found", "Attachment not found.");
  return { document: row.document, storageKey: await resolveStoredFile(row.document) };
}

export async function removeMaintenanceAttachment(tx: Tx, actor: TenantActor, id: string, attachmentId: string) {
  const r = await findScoped(tx, actor, id);
  if (r.status === "CLOSED") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "A closed request cannot be changed.");
  const row = await tx.maintenanceAttachment.findFirst({ where: { id: attachmentId, tenantId: actor.tenantId, requestId: id }, select: { id: true, documentId: true, document: { select: { storageKey: true, originalName: true } } } });
  if (!row) throw new AppError(404, "ERR_DOCUMENT_NOT_FOUND", "Not Found", "Attachment not found.");
  await tx.maintenanceAttachment.delete({ where: { id: row.id } });
  await tx.document.update({ where: { id: row.documentId }, data: { deletedAt: new Date() } });
  await writeAudit(tx, actor, "maintenance.attachment.remove", "maintenance_request", id, { before: { name: row.document.originalName } });
  return row.document.storageKey;
}
