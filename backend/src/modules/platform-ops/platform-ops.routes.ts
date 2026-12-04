import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { paginationMeta, parseListQuery } from "../../common/list-query.js";
import { prisma } from "../../db/prisma.js";
import { OPS_RETRYABLE_JOBS, startPlatformJob } from "../../jobs/job-registry.js";

export const platformOpsRouter = Router();
const actorOf = (response: Response) => response.locals.platformUser.id as string;
const idOf = (request: Request) => z.string().uuid().parse(request.params.id);

platformOpsRouter.get("/jobs", async (request, response) => {
  const query = parseListQuery(request.query, ["startedAt", "completedAt", "jobName", "status"], "startedAt");
  const status = z.enum(["RUNNING", "SUCCEEDED", "FAILED"]).optional().parse(request.query.status);
  const where = status ? { status } : {};
  const [data, total] = await prisma.$transaction([
    prisma.platformJobRun.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take,
      include: { requestedBy: { select: { id: true, name: true, email: true } } },
    }),
    prisma.platformJobRun.count({ where }),
  ]);
  response.json({ data, meta: paginationMeta(query.page, query.pageSize, total), retryableJobs: OPS_RETRYABLE_JOBS });
});

platformOpsRouter.post("/jobs", async (request, response) => {
  const { jobName } = z.object({ jobName: z.enum(OPS_RETRYABLE_JOBS as [typeof OPS_RETRYABLE_JOBS[number], ...typeof OPS_RETRYABLE_JOBS[number][]]) }).parse(request.body);
  const run = await startPlatformJob(jobName, actorOf(response));
  await prisma.platformAuditLog.create({ data: {
    platformUserId: actorOf(response), action: "platform.ops.job_start", entityType: "platform_job_run", entityId: run.id,
    after: { jobName, trigger: "PLATFORM" }, ip: request.ip, requestId: String(request.id),
  } });
  response.status(202).json({ run });
});

platformOpsRouter.post("/jobs/:id/retry", async (request, response) => {
  const id = idOf(request);
  const previous = await prisma.platformJobRun.findUnique({ where: { id } });
  if (!previous) throw new AppError(404, "ERR_JOB_RUN_NOT_FOUND", "Not Found", "Job run not found.");
  if (previous.status !== "FAILED") throw new AppError(409, "ERR_JOB_NOT_RETRYABLE", "Conflict", "Only failed job runs can be retried.");
  if (!OPS_RETRYABLE_JOBS.includes(previous.jobName as typeof OPS_RETRYABLE_JOBS[number])) throw new AppError(422, "ERR_JOB_RETRY_UNAVAILABLE", "Validation Error", "This job requires its dedicated maintenance procedure and cannot be retried from Platform Ops.");
  const run = await startPlatformJob(previous.jobName, actorOf(response), previous.id);
  await prisma.platformAuditLog.create({ data: {
    platformUserId: actorOf(response), action: "platform.ops.job_retry", entityType: "platform_job_run", entityId: run.id,
    before: { previousRunId: previous.id, status: previous.status }, after: { jobName: previous.jobName, retryOfId: previous.id },
    ip: request.ip, requestId: String(request.id),
  } });
  response.status(202).json({ run });
});
