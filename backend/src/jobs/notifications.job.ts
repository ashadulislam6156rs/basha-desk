// Job: send-notifications (প্রতি ১-২ মিনিটে চালান) — notification_outbox এর QUEUED বার্তা পাঠায়
//   EMAIL → SMTP (platform-mailer); SMS → HTTP gateway (SMS_API_URL / SMS_API_KEY / SMS_SENDER_ID)
//   প্রতিটি tenant আলাদা RLS context এ। SMS মাসিক সীমা (plan entitlement sms_monthly) পেরোলে SKIPPED_QUOTA; ব্যর্থ হলে backoff সহ ৫ বার চেষ্টা।
import type { Prisma } from "@prisma/client";
import { AppError } from "../common/app-error.js";
import { sendPlainEmail } from "../common/platform-mailer.js";
import { prisma } from "../db/prisma.js";
import { getTenantPlan } from "../modules/platform-billing/entitlement.service.js";

const MAX_ATTEMPTS = 5;
const BATCH = 100;

type Row = { id: string; tenantId: string; channel: "IN_APP" | "SMS" | "EMAIL"; toAddress: string; templateCode: string; payload: Prisma.JsonValue; attempts: number };

const str = (value: unknown) => (typeof value === "string" ? value : undefined);

/** templateCode → বিষয় ও বার্তা। অজানা template এ payload এর title/body, না থাকলে সাধারণ বার্তা। */
export function renderMessage(templateCode: string, payload: Prisma.JsonValue) {
  const p = (payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {}) as Record<string, unknown>;
  switch (templateCode) {
    case "invoice.issued":
      return { subject: `ইনভয়েস ${str(p.number) ?? ""}`.trim(), text: `আপনার ইনভয়েস ${str(p.number) ?? ""} জারি হয়েছে। মোট ${str(p.total) ?? ""} টাকা, শেষ তারিখ ${str(p.dueDate) ?? ""}।` };
    case "notice.broadcast":
      return { subject: str(p.title) ?? "নোটিশ", text: `${str(p.title) ?? "নোটিশ"}\n${str(p.body) ?? ""}`.trim() };
    default:
      return { subject: str(p.title) ?? "Basha Desk", text: str(p.body) ?? str(p.message) ?? "আপনার জন্য একটি নতুন বার্তা আছে।" };
  }
}

/** SMS segment: শুধু ASCII হলে ১৬০/১৫৩, বাংলা (Unicode) হলে ৭০/৬৭ অক্ষর। */
export function smsSegments(text: string) {
  const unicode = /[^\x00-\x7F]/.test(text);
  const [single, multi] = unicode ? [70, 67] : [160, 153];
  return text.length <= single ? 1 : Math.ceil(text.length / multi);
}

async function sendSms(to: string, text: string) {
  const url = process.env.SMS_API_URL;
  if (!url) throw new AppError(503, "ERR_SMS_NOT_CONFIGURED", "Not Configured", "SMS_API_URL is not configured.");
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(process.env.SMS_API_KEY ? { authorization: `Bearer ${process.env.SMS_API_KEY}` } : {}) },
    body: JSON.stringify({ to, message: text, ...(process.env.SMS_SENDER_ID ? { senderId: process.env.SMS_SENDER_ID } : {}) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`SMS gateway responded ${response.status}`);
  const body = (await response.json().catch(() => ({}))) as { id?: unknown; messageId?: unknown };
  return str(body.messageId) ?? str(body.id);
}

/** tenant এর এই মাসের SMS সীমা অনুযায়ী পাঠানো যাবে কি? true হলে segment ব্যবহার গণনা হয়ে যায়। */
async function reserveSmsQuota(tenantId: string, segments: number, now: Date) {
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    let entitlement;
    try {
      entitlement = (await getTenantPlan(tx, tenantId, now)).entitlements.get("sms_monthly");
    } catch {
      return false; // সাবস্ক্রিপশন সচল নয়
    }
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`sms:${tenantId}`}, 0))`;
    const usage = await tx.smsUsage.findUnique({ where: { tenantId_month: { tenantId, month } } });
    const used = usage?.segmentsUsed ?? 0;
    if (!entitlement?.isUnlimited && used + segments > (entitlement?.valueInt ?? 0)) return false;
    await tx.smsUsage.upsert({ where: { tenantId_month: { tenantId, month } }, create: { tenantId, month, segmentsUsed: segments }, update: { segmentsUsed: { increment: segments } } });
    return true;
  });
}

const backoffMs = (attempts: number) => Math.min(2 ** attempts * 60_000, 6 * 60 * 60_000);

async function deliver(row: Row, now: Date) {
  const { subject, text } = renderMessage(row.templateCode, row.payload);
  if (row.channel === "EMAIL") {
    await sendPlainEmail({ to: row.toAddress, subject, text });
    return { status: "SENT" as const };
  }
  if (row.channel === "SMS") {
    const segments = smsSegments(text);
    if (!(await reserveSmsQuota(row.tenantId, segments, now))) return { status: "SKIPPED_QUOTA" as const };
    return { status: "SENT" as const, providerMessageId: await sendSms(row.toAddress, text) };
  }
  return { status: "SENT" as const }; // IN_APP আলাদা টেবিলে; outbox এ এলেও সফল ধরা হয়
}

/** RLS: outbox tenant-scoped, তাই প্রতিটি tenant আলাদা transaction/context এ। */
const tenantTx = <T>(tenantId: string, work: (tx: Prisma.TransactionClient) => Promise<T>) =>
  prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return work(tx);
    },
    { timeout: 60_000, maxWait: 10_000 },
  );

export async function sendQueuedNotifications(now = new Date()) {
  const result = { tenants: 0, picked: 0, sent: 0, skippedQuota: 0, retried: 0, failedPermanently: 0, failed: [] as { tenantId: string; error: string }[] };
  const tenants = await prisma.tenant.findMany({ where: { status: "READY" }, select: { id: true } });
  result.tenants = tenants.length;

  for (const t of tenants) {
    try {
      // দখল: attempts বাড়িয়ে nextAttemptAt সরানো (worker মাঝপথে মরলে ৫ মিনিট পরে আবার চেষ্টা); SKIP LOCKED এ দুই worker একই বার্তা পায় না
      const rows = await tenantTx(t.id, (tx) => tx.$queryRaw<Row[]>`
        UPDATE notification_outbox SET attempts = attempts + 1, next_attempt_at = ${new Date(now.getTime() + 5 * 60_000)}
        WHERE id IN (
          SELECT id FROM notification_outbox WHERE status = 'QUEUED' AND next_attempt_at <= ${now}
          ORDER BY next_attempt_at LIMIT ${BATCH} FOR UPDATE SKIP LOCKED
        )
        RETURNING id, tenant_id AS "tenantId", channel, to_address AS "toAddress", template_code AS "templateCode", payload, attempts`);
      result.picked += rows.length;

      for (const row of rows) {
        try {
          const outcome = await deliver(row, now);
          await tenantTx(t.id, (tx) => tx.notificationOutbox.update({
            where: { id: row.id },
            data: { status: outcome.status, sentAt: outcome.status === "SENT" ? new Date() : null, error: null, ...("providerMessageId" in outcome && outcome.providerMessageId ? { providerMessageId: outcome.providerMessageId } : {}) },
          }));
          if (outcome.status === "SENT") result.sent += 1;
          else result.skippedQuota += 1;
        } catch (error) {
          const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
          const final = (error instanceof AppError && error.status === 503) || row.attempts >= MAX_ATTEMPTS;
          await tenantTx(t.id, (tx) => tx.notificationOutbox.update({
            where: { id: row.id },
            data: final ? { status: "FAILED", error: message } : { error: message, nextAttemptAt: new Date(now.getTime() + backoffMs(row.attempts)) },
          }));
          if (final) result.failedPermanently += 1;
          else result.retried += 1;
        }
      }
    } catch (error) {
      result.failed.push({ tenantId: t.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}
