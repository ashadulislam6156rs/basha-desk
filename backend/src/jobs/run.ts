// Job runner (cron/scheduler থেকে চালান):
//   dev:  npm run job -- subscription-lifecycle
//   prod: node dist/jobs/run.js subscription-lifecycle
// উদাহরণ crontab (প্রতিদিন ০৩:০০ ঢাকা = ২১:০০ UTC):  0 21 * * *  cd /app && node dist/jobs/run.js subscription-lifecycle
import { prisma } from "../db/prisma.js";
import { JOBS, runCliJob } from "./job-registry.js";

const name = process.argv[2];
if (!name || !Object.prototype.hasOwnProperty.call(JOBS, name)) {
  console.error(`Usage: run.ts <job>. Available: ${Object.keys(JOBS).join(", ")}`);
  process.exit(2);
}

const started = Date.now();
try {
  const run = await runCliJob(name);
  console.log(JSON.stringify({ job: name, ms: Date.now() - started, runId: run.id, status: run.status, result: run.result, error: run.error }));
  process.exitCode = run.status === "FAILED" ? 1 : 0;
} catch (error) {
  console.error(JSON.stringify({ job: name, error: error instanceof Error ? error.message : String(error) }));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
