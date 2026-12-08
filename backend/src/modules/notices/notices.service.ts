import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { paginationMeta, type ListQuery } from "../../common/list-query.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";

type Tx = Prisma.TransactionClient;
type Audience = "ALL" | "PROPERTY" | "SELECTED";
type Channel = "IN_APP" | "SMS" | "EMAIL";

const noticeSelect = {
  id: true, title: true, body: true, audience: true, propertyId: true, channels: true, sentAt: true, createdAt: true,
  property: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  _count: { select: { noticeRecipientsByNotice: true } },
} satisfies Prisma.NoticeSelect;

type Row = Prisma.NoticeGetPayload<{ select: typeof noticeSelect }>;
const present = ({ _count, ...n }: Row, readCount?: number) => ({ ...n, recipientCount: _count.noticeRecipientsByNotice, ...(readCount !== undefined ? { readCount } : {}) });

/** যে renter এর scope এর property তে চলমান (ACTIVE/ENDING) agreement আছে। */
function runningRenterWhere(actor: TenantActor, propertyId?: string | null): Prisma.RenterWhereInput {
  const scoped = scopedPropertyIds(actor.scope);
  return {
    tenantId: actor.tenantId,
    deletedAt: null,
    agreementsByRenter: { some: { status: { in: ["ACTIVE", "ENDING"] }, ...(propertyId ? { propertyId } : scoped ? { propertyId: scoped } : {}) } },
  };
}

async function checkAudience(tx: Tx, actor: TenantActor, audience: Audience, propertyId: string | null | undefined, renterIds: string[] | undefined) {
  if (audience === "ALL" && !actor.scope.all) throw new AppError(403, "ERR_NOTICE_SCOPE", "Forbidden", "Only users with access to all properties can notify everyone. Choose a property.");
  if (audience === "PROPERTY") {
    const p = await tx.property.findFirst({ where: { id: propertyId!, tenantId: actor.tenantId }, select: { id: true } });
    if (!p || !canAccessProperty(actor.scope, propertyId!)) throw new AppError(404, "ERR_PROPERTY_NOT_FOUND", "Not Found", "Property not found.");
  }
  if (audience === "SELECTED") {
    const ids = [...new Set(renterIds)];
    const found = await tx.renter.count({ where: { id: { in: ids }, ...runningRenterWhere(actor) } });
    if (found !== ids.length) throw new AppError(422, "ERR_NOTICE_RENTERS_INVALID", "Validation Error", "Some renters have no running agreement in your properties.");
  }
}

export async function listNotices(tx: Tx, actor: TenantActor, query: ListQuery, filter: { propertyId?: string; audience?: Audience; sent?: boolean }) {
  const scoped = scopedPropertyIds(actor.scope);
  const where: Prisma.NoticeWhereInput = {
    tenantId: actor.tenantId,
    // scope সীমিত user: নিজের property র notice + নিজের বানানো
    ...(scoped ? { OR: [{ propertyId: scoped }, { createdById: actor.userId }] } : {}),
    ...(filter.propertyId ? { propertyId: filter.propertyId } : {}),
    ...(filter.audience ? { audience: filter.audience } : {}),
    ...(filter.sent === true ? { sentAt: { not: null } } : filter.sent === false ? { sentAt: null } : {}),
    ...(query.search ? { AND: [{ OR: [{ title: { contains: query.search, mode: "insensitive" } }, { body: { contains: query.search, mode: "insensitive" } }] }] } : {}),
  };
  const [total, rows] = await Promise.all([
    tx.notice.count({ where }),
    tx.notice.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take, select: noticeSelect }),
  ]);
  return { items: rows.map((r) => present(r)), meta: paginationMeta(query.page, query.pageSize, total) };
}

async function findScoped(tx: Tx, actor: TenantActor, id: string) {
  const n = await tx.notice.findFirst({ where: { id, tenantId: actor.tenantId }, select: noticeSelect });
  const visible = n && (n.propertyId ? canAccessProperty(actor.scope, n.propertyId) : actor.scope.all || n.createdBy.id === actor.userId);
  if (!n || !visible) throw new AppError(404, "ERR_NOTICE_NOT_FOUND", "Not Found", "Notice not found.");
  return n;
}

export async function getNotice(tx: Tx, actor: TenantActor, id: string) {
  const n = await findScoped(tx, actor, id);
  const recipients = await tx.noticeRecipient.findMany({
    where: { tenantId: actor.tenantId, noticeId: id },
    orderBy: { renter: { fullName: "asc" } },
    select: { id: true, readAt: true, renter: { select: { id: true, fullName: true, phone: true } } },
  });
  return { ...present(n, recipients.filter((r) => r.readAt).length), recipients };
}

async function setSelectedRecipients(tx: Tx, actor: TenantActor, noticeId: string, renterIds: string[]) {
  await tx.noticeRecipient.deleteMany({ where: { tenantId: actor.tenantId, noticeId } });
  await tx.noticeRecipient.createMany({ data: [...new Set(renterIds)].map((renterId) => ({ tenantId: actor.tenantId, noticeId, renterId })) });
}

export async function createNotice(
  tx: Tx,
  actor: TenantActor,
  input: { title: string; body: string; audience: Audience; propertyId?: string | null; renterIds?: string[]; channels: Channel[] },
) {
  await checkAudience(tx, actor, input.audience, input.propertyId, input.renterIds);
  const n = await tx.notice.create({
    data: { tenantId: actor.tenantId, title: input.title, body: input.body, audience: input.audience, propertyId: input.audience === "PROPERTY" ? input.propertyId! : null, channels: input.channels, createdById: actor.userId },
    select: { id: true },
  });
  if (input.audience === "SELECTED") await setSelectedRecipients(tx, actor, n.id, input.renterIds!);
  await writeAudit(tx, actor, "notice.create", "notice", n.id, { after: { title: input.title, audience: input.audience } });
  return getNotice(tx, actor, n.id);
}

export async function updateNotice(tx: Tx, actor: TenantActor, id: string, input: { title?: string; body?: string; channels?: Channel[]; propertyId?: string | null; renterIds?: string[] }) {
  const before = await findScoped(tx, actor, id);
  if (before.sentAt) throw new AppError(409, "ERR_NOTICE_SENT", "Conflict", "A sent notice cannot be edited.");
  if (input.propertyId !== undefined && before.audience !== "PROPERTY") throw new AppError(422, "ERR_NOTICE_AUDIENCE", "Validation Error", "Only a property notice has a property.");
  if (input.renterIds !== undefined && before.audience !== "SELECTED") throw new AppError(422, "ERR_NOTICE_AUDIENCE", "Validation Error", "Only a selected-renters notice has a renter list.");
  if (input.propertyId) await checkAudience(tx, actor, "PROPERTY", input.propertyId, undefined);
  if (input.renterIds) {
    if (!input.renterIds.length) throw new AppError(422, "ERR_NOTICE_RENTERS_INVALID", "Validation Error", "Choose at least one renter.");
    await checkAudience(tx, actor, "SELECTED", null, input.renterIds);
    await setSelectedRecipients(tx, actor, id, input.renterIds);
  }
  const { renterIds: _ignored, ...data } = input;
  if (Object.keys(data).length) await tx.notice.update({ where: { id }, data: { ...data, ...(data.propertyId === null ? { propertyId: before.propertyId } : {}) } });
  await writeAudit(tx, actor, "notice.update", "notice", id, { before: { title: before.title }, after: { title: input.title ?? before.title } });
  return getNotice(tx, actor, id);
}

export async function deleteNotice(tx: Tx, actor: TenantActor, id: string) {
  const n = await findScoped(tx, actor, id);
  if (n.sentAt) throw new AppError(409, "ERR_NOTICE_SENT", "Conflict", "A sent notice cannot be deleted.");
  await tx.noticeRecipient.deleteMany({ where: { tenantId: actor.tenantId, noticeId: id } });
  await tx.notice.delete({ where: { id } });
  await writeAudit(tx, actor, "notice.delete", "notice", id, { before: { title: n.title } });
  return undefined;
}

/** পাঠানো: recipient ঠিক হয়, SMS/EMAIL চ্যানেলের জন্য outbox এ বার্তা সারিবদ্ধ হয় (worker পাঠায়)। */
export async function sendNotice(tx: Tx, actor: TenantActor, id: string) {
  const n = await findScoped(tx, actor, id);
  if (n.sentAt) throw new AppError(409, "ERR_NOTICE_SENT", "Conflict", "This notice was already sent.");
  await checkAudience(tx, actor, n.audience, n.propertyId, undefined);
  // concurrent send: sentAt দিয়ে একবারই দখল
  const claimed = await tx.notice.updateMany({ where: { id, tenantId: actor.tenantId, sentAt: null }, data: { sentAt: new Date() } });
  if (claimed.count !== 1) throw new AppError(409, "ERR_NOTICE_SENT", "Conflict", "This notice was already sent.");

  if (n.audience !== "SELECTED") {
    const renters = await tx.renter.findMany({ where: runningRenterWhere(actor, n.propertyId), select: { id: true } });
    await tx.noticeRecipient.deleteMany({ where: { tenantId: actor.tenantId, noticeId: id } });
    await tx.noticeRecipient.createMany({ data: renters.map((r) => ({ tenantId: actor.tenantId, noticeId: id, renterId: r.id })) });
  }
  const recipients = await tx.noticeRecipient.findMany({ where: { tenantId: actor.tenantId, noticeId: id }, select: { renter: { select: { id: true, fullName: true, phone: true, email: true } } } });
  if (!recipients.length) throw new AppError(422, "ERR_NOTICE_NO_RECIPIENTS", "Validation Error", "No renter with a running agreement matches this audience.");

  const outbox: Prisma.NotificationOutboxCreateManyInput[] = [];
  for (const { renter } of recipients) {
    const payload = { title: n.title, body: n.body, renterName: renter.fullName } satisfies Prisma.InputJsonObject;
    if (n.channels.includes("SMS") && renter.phone) outbox.push({ tenantId: actor.tenantId, channel: "SMS", toAddress: renter.phone, templateCode: "notice.broadcast", payload, relatedType: "notice", relatedId: id });
    if (n.channels.includes("EMAIL") && renter.email) outbox.push({ tenantId: actor.tenantId, channel: "EMAIL", toAddress: renter.email, templateCode: "notice.broadcast", payload, relatedType: "notice", relatedId: id });
  }
  if (outbox.length) await tx.notificationOutbox.createMany({ data: outbox });
  await writeAudit(tx, actor, "notice.send", "notice", id, { after: { recipients: recipients.length, queued: outbox.length } });
  return getNotice(tx, actor, id);
}
