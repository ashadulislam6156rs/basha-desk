import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { paginationMeta, type ListQuery } from "../../common/list-query.js";
import type { TenantActor } from "../../common/tenant-actor.js";

type Tx = Prisma.TransactionClient;

const select = { id: true, title: true, body: true, link: true, readAt: true, createdAt: true } satisfies Prisma.InAppNotificationSelect;

/** লগইন করা user এর নিজের in-app notification (অন্যের দেখা যায় না)। */
export async function listMyNotifications(tx: Tx, actor: TenantActor, query: ListQuery, filter: { unread?: boolean }) {
  const where: Prisma.InAppNotificationWhereInput = { tenantId: actor.tenantId, userId: actor.userId, ...(filter.unread ? { readAt: null } : {}) };
  const [total, items, unreadCount] = await Promise.all([
    tx.inAppNotification.count({ where }),
    tx.inAppNotification.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take, select }),
    tx.inAppNotification.count({ where: { tenantId: actor.tenantId, userId: actor.userId, readAt: null } }),
  ]);
  return { items, meta: { ...paginationMeta(query.page, query.pageSize, total), unreadCount } };
}

export async function unreadCount(tx: Tx, actor: TenantActor) {
  return { unreadCount: await tx.inAppNotification.count({ where: { tenantId: actor.tenantId, userId: actor.userId, readAt: null } }) };
}

export async function markRead(tx: Tx, actor: TenantActor, id: string) {
  const n = await tx.inAppNotification.findFirst({ where: { id, tenantId: actor.tenantId, userId: actor.userId }, select: { id: true } });
  if (!n) throw new AppError(404, "ERR_NOTIFICATION_NOT_FOUND", "Not Found", "Notification not found.");
  await tx.inAppNotification.updateMany({ where: { id, readAt: null }, data: { readAt: new Date() } });
  return tx.inAppNotification.findUniqueOrThrow({ where: { id }, select });
}

export async function markAllRead(tx: Tx, actor: TenantActor) {
  const done = await tx.inAppNotification.updateMany({ where: { tenantId: actor.tenantId, userId: actor.userId, readAt: null }, data: { readAt: new Date() } });
  return { updated: done.count };
}

export async function deleteNotification(tx: Tx, actor: TenantActor, id: string) {
  const done = await tx.inAppNotification.deleteMany({ where: { id, tenantId: actor.tenantId, userId: actor.userId } });
  if (done.count !== 1) throw new AppError(404, "ERR_NOTIFICATION_NOT_FOUND", "Not Found", "Notification not found.");
  return undefined;
}
