// Agreement (P2-07), charges (P2-08), deposit (P2-09) integration। আসল DB, প্রতিটি কেস rollback।
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import type { TenantActor } from "../../src/common/tenant-actor.js";
import {
  activateAgreement,
  addCharge,
  cancelAgreement,
  createAgreement,
  deleteDraftAgreement,
  endAgreement,
  endCharge,
  getAgreement,
  getDeposit,
  giveNotice,
  recordDepositTxn,
  updateAgreement,
  withdrawNotice,
} from "../../src/modules/agreements/agreements.service.js";
import {
  agreementActivateSchema,
  agreementCreateSchema,
  agreementUpdateSchema,
  chargeAddSchema,
  depositTxnSchema,
} from "../../src/modules/agreements/agreements.validation.js";
import { createProperty } from "../../src/modules/properties/properties.service.js";
import { propertyCreateSchema } from "../../src/modules/properties/properties.validation.js";
import { inRollback, prisma, tenantFixture, type Tx } from "../helpers/db.js";

after(async () => {
  await prisma.$disconnect();
});

const codeOf = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e as { code?: string }).code ?? String(e));
const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Owner + এক property তে দুটো space + একজন renter + চার্জের ধরন। */
async function world(tx: Tx) {
  const { owner, manager } = await tenantFixture(tx);
  const property = await createProperty(tx, owner, propertyCreateSchema.parse({ name: "Rahman Villa", address: "Dhanmondi" }));
  const [a1, a2] = await Promise.all(
    ["A1", "A2"].map((code) =>
      tx.space.create({ data: { tenantId: owner.tenantId, propertyId: property.id, code, type: "FLAT", defaultRent: 15000 } }),
    ),
  );
  const renter = await tx.renter.create({ data: { tenantId: owner.tenantId, fullName: "Karim", phone: "+8801712345678" } });
  const renter2 = await tx.renter.create({ data: { tenantId: owner.tenantId, fullName: "Rahim", phone: "+8801812345678" } });
  const gas = await tx.chargeType.create({ data: { tenantId: owner.tenantId, code: "GAS", nameBn: "গ্যাস", nameEn: "Gas", category: "GAS" } });
  return { owner, manager, property, a1, a2, renter, renter2, gas };
}

const draft = (tx: Tx, actor: TenantActor, renterId: string, spaceIds: string[], extra: Record<string, unknown> = {}) =>
  createAgreement(
    tx,
    actor,
    agreementCreateSchema.parse({ renterId, spaces: spaceIds.map((spaceId) => ({ spaceId })), startDate: "2026-12-01", securityDeposit: 30000, ...extra }),
  );
const activate = (tx: Tx, actor: TenantActor, id: string, version: number, depositReceived?: Record<string, unknown>) =>
  activateAgreement(tx, actor, id, agreementActivateSchema.parse({ version, depositReceived }));

describe("agreements", () => {
  it("creates numbered drafts with default rent and charges", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const first = await draft(tx, w.owner, w.renter.id, [w.a1.id, w.a2.id], {
        charges: [{ chargeTypeId: w.gas.id, amount: 1080 }],
      });
      const second = await draft(tx, w.owner, w.renter2.id, [w.a1.id]);
      return { first, second };
    });
    assert.equal(r.first.number, "AG-2026-0001");
    assert.equal(r.second.number, "AG-2026-0002");
    assert.equal(r.first.status, "DRAFT");
    assert.equal(r.first.monthlyRent, "30000.00");
    assert.equal(r.first.charges[0].chargeType.code, "GAS");
    assert.equal(r.first.charges[0].startDate.toISOString().slice(0, 10), "2026-12-01");
  });

  it("rejects spaces from two properties and out-of-scope spaces", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const other = await createProperty(tx, w.owner, propertyCreateSchema.parse({ name: "Other", address: "Ctg" }));
      const b1 = await tx.space.create({ data: { tenantId: w.owner.tenantId, propertyId: other.id, code: "B1", type: "SHOP" } });
      return {
        mixed: await codeOf(draft(tx, w.owner, w.renter.id, [w.a1.id, b1.id])),
        scoped: await codeOf(draft(tx, w.manager, w.renter.id, [w.a1.id])),
      };
    });
    assert.deepEqual(r, { mixed: "ERR_SPACES_MIXED_PROPERTIES", scoped: "ERR_SPACE_INVALID" });
  });

  it("edits drafts with optimistic locking and freezes terms after activation", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
      const edited = await updateAgreement(tx, w.owner, ag.id, agreementUpdateSchema.parse({ version: ag.version, spaces: [{ spaceId: w.a2.id, rentAmount: 18000 }], billingDay: 5 }));
      const stale = await codeOf(updateAgreement(tx, w.owner, ag.id, agreementUpdateSchema.parse({ version: ag.version, billingDay: 9 })));
      await activate(tx, w.owner, ag.id, edited.version);
      const frozen = await codeOf(updateAgreement(tx, w.owner, ag.id, agreementUpdateSchema.parse({ version: edited.version + 1, billingDay: 9 })));
      return { spaces: edited.spaces.map((s) => `${s.space.code}:${s.rentAmount}`), billingDay: edited.billingDay, stale, frozen };
    });
    assert.deepEqual(r.spaces, ["A2:18000"]);
    assert.equal(r.billingDay, 5);
    assert.equal(r.stale, "ERR_AGREEMENT_VERSION_CONFLICT");
    assert.equal(r.frozen, "ERR_AGREEMENT_NOT_DRAFT");
  });

  it("activation occupies spaces, opens the deposit and records the first receipt", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id, w.a2.id]);
      const active = await activate(tx, w.owner, ag.id, ag.version, { amount: 20000, method: "BKASH", reference: "TRX1" });
      const spaces = await tx.space.findMany({ where: { id: { in: [w.a1.id, w.a2.id] } }, select: { status: true } });
      return { active, spaces: spaces.map((s) => s.status), deposit: await getDeposit(tx, w.owner, ag.id) };
    });
    assert.equal(r.active.status, "ACTIVE");
    assert.ok(r.active.activatedAt);
    assert.deepEqual(r.spaces, ["OCCUPIED", "OCCUPIED"]);
    assert.ok(r.active.spaces.every((s) => s.isActive));
    assert.equal(r.deposit.agreed, "30000.00");
    assert.equal(r.deposit.balance, "20000.00");
    assert.deepEqual(r.deposit.transactions.map((t) => `${t.type}:${t.amount}:${t.method}`), ["RECEIVED:20000:BKASH"]);
  });

  it("a second agreement cannot take a space that is already occupied", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const first = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
      const second = await draft(tx, w.owner, w.renter2.id, [w.a1.id]);
      await activate(tx, w.owner, first.id, first.version);
      const err = await activate(tx, w.owner, second.id, second.version).catch((e) => e);
      const secondAfter = await getAgreement(tx, w.owner, second.id);
      return { code: err.code, spaceId: err.extensions?.spaceId, a1: w.a1.id, secondStatus: secondAfter.status };
    });
    assert.equal(r.code, "ERR_SPACE_UNAVAILABLE");
    assert.equal(r.spaceId, r.a1);
    assert.equal(r.secondStatus, "DRAFT");
  });

  it("the database refuses overlapping active bookings even if app checks are bypassed", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const w = await world(tx);
        const first = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
        await activate(tx, w.owner, first.id, first.version);
        const second = await draft(tx, w.owner, w.renter2.id, [w.a1.id], { startDate: "2027-01-01" });
        // app check এড়াতে space কে জোর করে VACANT করা (যেমন কোনো bug করলে)
        await tx.space.update({ where: { id: w.a1.id }, data: { status: "VACANT" } });
        await activate(tx, w.owner, second.id, second.version);
      }),
      /agreement_spaces_no_overlap_active/,
    );
  });

  it("notice → ENDING, withdraw, then move-out frees spaces and returns a settlement", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id], { charges: [{ chargeTypeId: w.gas.id, amount: 1080 }] });
      let cur = await activate(tx, w.owner, ag.id, ag.version, { amount: 30000, method: "CASH" });
      cur = await giveNotice(tx, w.owner, ag.id, { version: cur.version, plannedEndDate: d("2027-05-31") });
      const ending = { status: cur.status, end: cur.endDate?.toISOString().slice(0, 10), toDate: cur.spaces[0].toDate?.toISOString().slice(0, 10) };
      cur = await withdrawNotice(tx, w.owner, ag.id, { version: cur.version });
      const withdrawn = { status: cur.status, end: cur.endDate };
      const ended = await endAgreement(tx, w.owner, ag.id, { version: cur.version, moveOutDate: d("2027-03-15") });
      const space = await tx.space.findUniqueOrThrow({ where: { id: w.a1.id }, select: { status: true } });
      return { ending, withdrawn, ended, space: space.status };
    });
    assert.deepEqual(r.ending, { status: "ENDING", end: "2027-05-31", toDate: "2027-05-31" });
    assert.deepEqual(r.withdrawn, { status: "ACTIVE", end: null });
    assert.equal(r.ended.agreement.status, "ENDED");
    assert.equal(r.ended.agreement.spaces[0].isActive, false);
    assert.equal(r.ended.agreement.charges[0].endDate?.toISOString().slice(0, 10), "2027-03-15");
    assert.equal(r.ended.agreement.charges[0].isActive, false);
    assert.deepEqual(r.ended.settlement, { outstanding: "0.00", depositBalance: "30000.00" });
    assert.equal(r.space, "VACANT");
  });

  it("cancel: drafts freely; active only without invoices and after the deposit is refunded", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const d1 = await draft(tx, w.owner, w.renter.id, [w.a2.id]);
      const draftCancel = (await cancelAgreement(tx, w.owner, d1.id, { version: d1.version, reason: "Renter changed mind" })).status;

      const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
      let cur = await activate(tx, w.owner, ag.id, ag.version, { amount: 5000, method: "CASH" });
      const unsettled = await codeOf(cancelAgreement(tx, w.owner, ag.id, { version: cur.version, reason: "Mistake" }));
      await recordDepositTxn(tx, w.owner, ag.id, depositTxnSchema.parse({ type: "REFUNDED", amount: 5000, method: "CASH", reason: "Cancelled" }));
      cur = await getAgreement(tx, w.owner, ag.id);
      const cancelled = await cancelAgreement(tx, w.owner, ag.id, { version: cur.version, reason: "Mistake" });
      const space = await tx.space.findUniqueOrThrow({ where: { id: w.a1.id }, select: { status: true } });

      // invoice থাকলে cancel নয়
      const ag2 = await draft(tx, w.owner, w.renter2.id, [w.a2.id]);
      const act2 = await activate(tx, w.owner, ag2.id, ag2.version);
      await tx.invoice.create({
        data: {
          tenantId: w.owner.tenantId, propertyId: w.property.id, agreementId: ag2.id, renterId: w.renter2.id, status: "ISSUED", number: "INV-TEST-1", issueDate: d("2026-12-01"),
          periodStart: d("2026-12-01"), periodEnd: d("2026-12-31"), dueDate: d("2026-12-07"), subtotal: 15000, total: 15000,
        },
      });
      const withInvoice = await codeOf(cancelAgreement(tx, w.owner, ag2.id, { version: act2.version, reason: "x y z" }));
      return { draftCancel, unsettled, cancelled: cancelled.status, reason: cancelled.cancelReason, space: space.status, withInvoice };
    });
    assert.deepEqual(r, {
      draftCancel: "CANCELLED",
      unsettled: "ERR_DEPOSIT_NOT_SETTLED",
      cancelled: "CANCELLED",
      reason: "Mistake",
      space: "VACANT",
      withInvoice: "ERR_AGREEMENT_HAS_INVOICES",
    });
  });

  it("only drafts can be deleted", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const a = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
      const b = await draft(tx, w.owner, w.renter2.id, [w.a2.id]);
      await activate(tx, w.owner, b.id, b.version);
      await deleteDraftAgreement(tx, w.owner, a.id);
      return { gone: await codeOf(getAgreement(tx, w.owner, a.id)), active: await codeOf(deleteDraftAgreement(tx, w.owner, b.id)) };
    });
    assert.deepEqual(r, { gone: "ERR_AGREEMENT_NOT_FOUND", active: "ERR_AGREEMENT_NOT_DRAFT" });
  });

  it("adds and ends recurring charges on a running agreement", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
      await activate(tx, w.owner, ag.id, ag.version);
      const added = await addCharge(tx, w.owner, ag.id, chargeAddSchema.parse({ chargeTypeId: w.gas.id, amount: 975, startDate: "2027-01-01" }));
      const early = await codeOf(addCharge(tx, w.owner, ag.id, chargeAddSchema.parse({ chargeTypeId: w.gas.id, amount: 1, startDate: "2026-01-01" })));
      const ended = await endCharge(tx, w.owner, ag.id, added.charges[0].id, d("2027-06-30"));
      return { early, charge: ended.charges[0] };
    });
    assert.equal(r.early, "ERR_VALIDATION");
    assert.equal(r.charge.amount.toString(), "975");
    assert.equal(r.charge.isActive, false);
    assert.equal(r.charge.endDate?.toISOString().slice(0, 10), "2027-06-30");
  });

  it("hides agreements on other properties from a scoped manager", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
      return codeOf(getAgreement(tx, w.manager, ag.id));
    });
    assert.equal(r, "ERR_AGREEMENT_NOT_FOUND");
  });
});

describe("deposits", () => {
  it("never exceeds the agreed amount or goes negative, and keeps an ordered ledger", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
      await activate(tx, w.owner, ag.id, ag.version, { amount: 10000, method: "CASH" });
      const txn = (type: string, amount: number, extra: Record<string, unknown> = {}) =>
        recordDepositTxn(tx, w.owner, ag.id, depositTxnSchema.parse({ type, amount, method: "CASH", reason: "test", ...extra }));
      const over = await codeOf(txn("RECEIVED", 25000));
      await txn("RECEIVED", 20000);
      const tooMuch = await codeOf(txn("REFUNDED", 30001));
      await txn("FORFEITED", 2000, { method: undefined, reason: "Wall damage" });
      const final = await txn("REFUNDED", 28000);
      return { over, tooMuch, final };
    });
    assert.equal(r.over, "ERR_DEPOSIT_EXCEEDS_AGREED");
    assert.equal(r.tooMuch, "ERR_DEPOSIT_INSUFFICIENT");
    assert.equal(r.final.balance, "0.00");
    assert.deepEqual(r.final.transactions.map((t) => `${t.type}:${t.amount}`), ["RECEIVED:10000", "RECEIVED:20000", "FORFEITED:2000", "REFUNDED:28000"]);
  });

  it("requires a draft to be activated before deposit activity", async () => {
    const r = await inRollback(async (tx) => {
      const w = await world(tx);
      const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
      return codeOf(recordDepositTxn(tx, w.owner, ag.id, depositTxnSchema.parse({ type: "RECEIVED", amount: 1, method: "CASH" })));
    });
    assert.equal(r, "ERR_DEPOSIT_NOT_FOUND");
  });

  it("deposit transactions are append-only in the database", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const w = await world(tx);
        const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
        await activate(tx, w.owner, ag.id, ag.version, { amount: 1000, method: "CASH" });
        const t = await tx.depositTransaction.findFirstOrThrow({ where: { tenantId: w.owner.tenantId } });
        await tx.depositTransaction.update({ where: { id: t.id }, data: { amount: 1 } });
      }),
      /append-only/,
    );
  });

  it("the database refuses a negative deposit balance", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const w = await world(tx);
        const ag = await draft(tx, w.owner, w.renter.id, [w.a1.id]);
        await activate(tx, w.owner, ag.id, ag.version);
        await tx.deposit.updateMany({ where: { agreementId: ag.id }, data: { balance: -1 } });
      }),
      /deposits_balance_chk/,
    );
  });
});
