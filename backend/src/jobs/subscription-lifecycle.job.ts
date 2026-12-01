// Daily job: subscription-lifecycle (প্রতিদিন একবার, যেমন ০৩:০০ Asia/Dhaka)
//   - মেয়াদ শেষের SUBSCRIPTION_REMINDER_DAYS আগে Owner কে রিমাইন্ডার (outbox + in-app)
//   - মেয়াদ/trial শেষ → subscription PAST_DUE (grace শুরু)
//   - grace শেষ → tenant SUSPENDED (reason PAYMENT_OVERDUE)
// Idempotent: একই দিনে বারবার চালালেও ডুপ্লিকেট রিমাইন্ডার/অ্যাকশন হয় না।
import type { Prisma } from "@prisma/client";
import { env } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { SUSPEND_REASON_NONPAYMENT } from "../modules/platform-billing/platform-billing.service.js";
import {
  addDays,
  decideLifecycle,
  paidThrough,
  type LiveSubscriptionStatus,
} from "../modules/platform-billing/subscription-lifecycle.js";

type Tx = Prisma.TransactionClient;

export type LifecycleRunResult = {
  checked: number;
  reminders: number;
  markedPastDue: number;
  suspended: number;
  failed: { subscriptionId: string; error: string }[];
};

async function notifyOwner(
  tx: Tx,
  tenantId: string,
  subscriptionId: string,
  templateCode: string,
  title: string,
  body: string,
  payload: Prisma.InputJsonObject,
) {
  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { ownerUserId: true } });
  if (!tenant.ownerUserId) return false;
  const owner = await tx.user.findUniqueOrThrow({
    where: { id: tenant.ownerUserId },
    select: { id: true, email: true, phone: true },
  });
  const address = owner.email ?? owner.phone;
  if (address) {
    // প্রবাহ: outbox → (ভবিষ্যৎ) notification worker → email/SMS
    await tx.notificationOutbox.create({
      data: {
        tenantId,
        channel: owner.email ? "EMAIL" : "SMS",
        toUserId: owner.id,
        toAddress: address,
        templateCode,
        payload,
        relatedType: "subscription",
        relatedId: subscriptionId,
      },
    });
  }
  await tx.inAppNotification.create({
    data: { tenantId, userId: owner.id, title, body, link: "/settings/billing" },
  });
  return true;
}

export async function runSubscriptionLifecycle(now = new Date()): Promise<LifecycleRunResult> {
  const result: LifecycleRunResult = { checked: 0, reminders: 0, markedPastDue: 0, suspended: 0, failed: [] };
  const subscriptions = await prisma.subscription.findMany({
    where: { status: { in: ["TRIALING", "ACTIVE", "PAST_DUE"] } },
    select: {
      id: true,
      tenantId: true,
      status: true,
      trialEndsAt: true,
      currentPeriodEnd: true,
      tenant: { select: { status: true } },
    },
  });

  for (const sub of subscriptions) {
    result.checked += 1;
    const dates = { ...sub, status: sub.status as LiveSubscriptionStatus };
    const decision = decideLifecycle(dates, sub.tenant.status, now, env.TENANT_GRACE_DAYS, env.SUBSCRIPTION_REMINDER_DAYS);
    if (!decision.markPastDue && !decision.suspendTenant && decision.reminderDay === null) continue;

    try {
      // প্রতি tenant আলাদা transaction: একটার ভুলে বাকিরা আটকায় না
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.tenant_id', ${sub.tenantId}, true)`;
        const end = paidThrough(dates);

        if (decision.reminderDay !== null && end) {
          const templateCode = `subscription.expiring.d${decision.reminderDay}`;
          // এই মেয়াদের জন্য এই রিমাইন্ডার আগে গেছে কি না (renew হলে নতুন মেয়াদে আবার যাবে)
          const already = await tx.notificationOutbox.findFirst({
            where: {
              tenantId: sub.tenantId,
              templateCode,
              relatedId: sub.id,
              createdAt: { gte: addDays(end, -(decision.reminderDay + 1)) },
            },
            select: { id: true },
          });
          if (!already) {
            const sent = await notifyOwner(
              tx,
              sub.tenantId,
              sub.id,
              templateCode,
              sub.status === "TRIALING" ? "ট্রায়ালের মেয়াদ শেষ হচ্ছে" : "সাবস্ক্রিপশনের মেয়াদ শেষ হচ্ছে",
              `আপনার ${sub.status === "TRIALING" ? "ট্রায়াল" : "প্যাকেজের মেয়াদ"} ${decision.reminderDay} দিনের মধ্যে শেষ হবে। চালু রাখতে পেমেন্ট করুন।`,
              { daysLeft: decision.reminderDay, endsAt: end.toISOString(), status: sub.status },
            );
            if (sent) result.reminders += 1;
          }
        }

        if (decision.markPastDue) {
          const moved = await tx.subscription.updateMany({
            where: { id: sub.id, status: sub.status },
            data: { status: "PAST_DUE" },
          });
          if (moved.count === 1) {
            result.markedPastDue += 1;
            await notifyOwner(
              tx,
              sub.tenantId,
              sub.id,
              "subscription.grace_started",
              "মেয়াদ শেষ: পেমেন্ট বাকি",
              `মেয়াদ শেষ হয়েছে। ${env.TENANT_GRACE_DAYS} দিনের মধ্যে পেমেন্ট না করলে workspace সাময়িক বন্ধ হবে।`,
              { graceDays: env.TENANT_GRACE_DAYS, endedAt: end?.toISOString() ?? null },
            );
          }
        }

        if (decision.suspendTenant) {
          const suspended = await tx.tenant.updateMany({
            where: { id: sub.tenantId, status: "READY" },
            data: { status: "SUSPENDED", statusReason: SUSPEND_REASON_NONPAYMENT, suspendedAt: now },
          });
          if (suspended.count === 1) {
            result.suspended += 1;
            await tx.session.updateMany({ where: { tenantId: sub.tenantId, revokedAt: null }, data: { revokedAt: now } });
            await tx.platformAuditLog.create({
              data: {
                platformUserId: null,
                tenantId: sub.tenantId,
                action: "system.tenant.suspend_nonpayment",
                entityType: "tenant",
                entityId: sub.tenantId,
                after: { status: "SUSPENDED", reason: SUSPEND_REASON_NONPAYMENT, subscriptionId: sub.id },
              },
            });
            // Suspend এর পর Owner লগইন করতে পারবে না, তাই শুধু email/SMS কাজে আসবে
            await notifyOwner(
              tx,
              sub.tenantId,
              sub.id,
              "tenant.suspended_nonpayment",
              "Workspace সাময়িক বন্ধ",
              "পেমেন্ট বাকি থাকায় workspace বন্ধ করা হয়েছে। আপনার সব ডাটা নিরাপদ আছে; পেমেন্ট করলেই আবার চালু হবে।",
              { reason: SUSPEND_REASON_NONPAYMENT },
            );
          }
        }
      });
    } catch (error) {
      result.failed.push({ subscriptionId: sub.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}
