// NID key rotation: পুরনো key তে এনক্রিপ্ট করা সব NID বর্তমান key তে আবার লেখে।
// ধাপ: (১) নতুন key NID_ENCRYPTION_KEY এ, NID_ENCRYPTION_KEY_ID বাড়ান, পুরনোটা
//       NID_ENCRYPTION_PREVIOUS_KEYS="<oldId>:<oldHex>" এ রাখুন; deploy করুন।
//      (২) `npm run job -- rotate-nid-keys` (prod: node dist/jobs/run.js rotate-nid-keys)।
//      (৩) remaining = 0 হলে পুরনো key PREVIOUS থেকে সরান।
// Idempotent; প্রতি tenant আলাদা transaction।
import { prisma } from "../db/prisma.js";
import { currentNidKeyId, decryptNid, encryptNid, nidKeyId } from "../lib/nid-crypto.js";

export async function rotateNidKeys() {
  const current = currentNidKeyId();
  const tenants = await prisma.tenant.findMany({ select: { id: true } });
  let rotated = 0;
  let remaining = 0;
  const failed: { tenantId: string; error: string }[] = [];

  for (const { id: tenantId } of tenants) {
    try {
      await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
          const renters = await tx.renter.findMany({ where: { tenantId, nidEnc: { not: null } }, select: { id: true, nidEnc: true } });
          for (const r of renters) {
            if (nidKeyId(r.nidEnc!) === current) continue;
            const plain = decryptNid(r.nidEnc!, tenantId);
            await tx.renter.update({ where: { id: r.id }, data: { nidEnc: new Uint8Array(encryptNid(plain, tenantId)) } });
            rotated += 1;
          }
        },
        { timeout: 120_000 },
      );
    } catch (error) {
      failed.push({ tenantId, error: error instanceof Error ? error.message : String(error) });
    }
  }

  // যাচাই: এখনো পুরনো key তে কতগুলো (failed tenant গুলোর জন্য)
  for (const { tenantId } of failed) {
    remaining += await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      const rows = await tx.renter.findMany({ where: { tenantId, nidEnc: { not: null } }, select: { nidEnc: true } });
      return rows.filter((r) => nidKeyId(r.nidEnc!) !== current).length;
    });
  }
  return { currentKeyId: current, tenants: tenants.length, rotated, remaining, failed };
}
