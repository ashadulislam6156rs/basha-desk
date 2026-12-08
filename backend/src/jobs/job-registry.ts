import { Prisma } from "@prisma/client";
import { AppError } from "../common/app-error.js";
import { prisma } from "../db/prisma.js";
import { generateMonthlyInvoices, markOverdueInvoices } from "./billing.job.js";
import { backfillLedger } from "./ledger-backfill.job.js";
import { sendQueuedNotifications } from "./notifications.job.js";
import { rotateNidKeys } from "./rotate-nid-keys.job.js";
import { runSubscriptionLifecycle } from "./subscription-lifecycle.job.js";

export const JOBS = {
  "subscription-lifecycle": () => runSubscriptionLifecycle(),
  "rotate-nid-keys": () => rotateNidKeys(),
  "generate-monthly-invoices": () => generateMonthlyInvoices(),
  "mark-overdue": () => markOverdueInvoices(),
  "send-notifications": () => sendQueuedNotifications(),
  "backfill-ledger": () => backfillLedger(),
} as const;
export type JobName = keyof typeof JOBS;
export const OPS_RETRYABLE_JOBS: JobName[] = ["subscription-lifecycle", "generate-monthly-invoices", "mark-overdue"];

function parseJobName(value: string): JobName {
  if (!(value in JOBS)) throw new AppError(404, "ERR_JOB_NOT_FOUND", "Not Found", "Unknown platform job.");
  return value as JobName;
}

async function createRun(name: JobName, trigger: "CLI" | "PLATFORM", requestedById?: string, retryOfId?: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`platform-job:${name}`}, 0))`;
    const active = await tx.platformJobRun.findFirst({ where: { jobName: name, status: "RUNNING" }, select: { id: true } });
    if (active) throw new AppError(409, "ERR_JOB_ALREADY_RUNNING", "Conflict", `The ${name} job is already running.`);
    return tx.platformJobRun.create({ data: { jobName: name, trigger, requestedById, retryOfId } });
  });
}

function resultForStorage(value: unknown): Prisma.InputJsonValue {
  const json = JSON.parse(JSON.stringify(value ?? null)) as unknown;
  if (json && typeof json === "object" && !Array.isArray(json)) {
    const record = json as Record<string, unknown>;
    if (Array.isArray(record.failed) && record.failed.length > 50) {
      return { ...record, failedTotal: record.failed.length, failed: record.failed.slice(0, 50) } as Prisma.InputJsonObject;
    }
  }
  return json as Prisma.InputJsonValue;
}

function hasFailures(value: unknown) {
  return Boolean(value && typeof value === "object" && Array.isArray((value as { failed?: unknown }).failed) && (value as { failed: unknown[] }).failed.length);
}

export async function executeJobRun(runId: string, name: JobName) {
  const completedAt = new Date();
  try {
    const result = await JOBS[name]();
    const status = hasFailures(result) ? "FAILED" : "SUCCEEDED";
    return await prisma.platformJobRun.update({ where: { id: runId }, data: { status, completedAt, result: resultForStorage(result) } });
  } catch (error) {
    return prisma.platformJobRun.update({ where: { id: runId }, data: {
      status: "FAILED", completedAt,
      error: (error instanceof Error ? error.stack ?? error.message : String(error)).slice(0, 8000),
    } });
  }
}

export async function startPlatformJob(nameValue: string, requestedById: string, retryOfId?: string) {
  const name = parseJobName(nameValue);
  const run = await createRun(name, "PLATFORM", requestedById, retryOfId);
  setTimeout(() => { void executeJobRun(run.id, name).catch((error) => console.error("Failed to persist platform job result", error)); }, 0);
  return run;
}

export async function runCliJob(nameValue: string) {
  const name = parseJobName(nameValue);
  const run = await createRun(name, "CLI");
  return executeJobRun(run.id, name);
}
