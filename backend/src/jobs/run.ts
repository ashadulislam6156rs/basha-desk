// Job runner (cron/scheduler থেকে চালান):
//   dev:  npm run job -- subscription-lifecycle
//   prod: node dist/jobs/run.js subscription-lifecycle
// উদাহরণ crontab (প্রতিদিন ০৩:০০ ঢাকা = ২১:০০ UTC):  0 21 * * *  cd /app && node dist/jobs/run.js subscription-lifecycle
import { prisma } from "../db/prisma.js";
import { generateMonthlyInvoices, markOverdueInvoices } from "./billing.job.js";
import { rotateNidKeys } from "./rotate-nid-keys.job.js";
import { runSubscriptionLifecycle } from "./subscription-lifecycle.job.js";

const JOBS: Record<string, () => Promise<unknown>> = {
  "subscription-lifecycle": () => runSubscriptionLifecycle(),
  "rotate-nid-keys": () => rotateNidKeys(),
  // প্রতিদিন ০২:০০ ঢাকা (২০:০০ UTC):  0 20 * * *
  "generate-monthly-invoices": () => generateMonthlyInvoices(),
  // প্রতিদিন ০১:০০ ঢাকা (১৯:০০ UTC):  0 19 * * *
  "mark-overdue": () => markOverdueInvoices(),
};

const name = process.argv[2];
const job = name ? JOBS[name] : undefined;
if (!job) {
  console.error(`Usage: run.ts <job>. Available: ${Object.keys(JOBS).join(", ")}`);
  process.exit(2);
}

const started = Date.now();
try {
  const result = await job();
  console.log(JSON.stringify({ job: name, ms: Date.now() - started, result }));
  const failed = (result as { failed?: unknown[] })?.failed?.length ?? 0;
  process.exitCode = failed > 0 ? 1 : 0;
} catch (error) {
  console.error(JSON.stringify({ job: name, error: error instanceof Error ? error.message : String(error) }));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
