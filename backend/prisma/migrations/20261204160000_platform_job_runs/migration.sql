CREATE TABLE "platform_job_runs" (
  "id" UUID NOT NULL,
  "job_name" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RUNNING',
  "trigger" TEXT NOT NULL DEFAULT 'CLI',
  "requested_by_id" UUID,
  "retry_of_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(6),
  "result" JSONB,
  "error" TEXT,
  CONSTRAINT "platform_job_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_job_runs_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "platform_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "platform_job_runs_created_at_idx" ON "platform_job_runs"("created_at");
CREATE INDEX "platform_job_runs_job_name_started_at_idx" ON "platform_job_runs"("job_name", "started_at");
