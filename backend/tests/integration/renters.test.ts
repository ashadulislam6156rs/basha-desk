// Renter integration (Plan P2-04)। আসল DB, প্রতিটি কেস rollback।
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { parseListQuery } from "../../src/common/list-query.js";
import type { TenantActor } from "../../src/common/tenant-actor.js";
import { setNidKeyringForTests } from "../../src/lib/nid-crypto.js";
import { createProperty } from "../../src/modules/properties/properties.service.js";
import { propertyCreateSchema } from "../../src/modules/properties/properties.validation.js";
import { createRenter, deleteRenter, getRenter, listRenters, revealRenterNid, updateRenter } from "../../src/modules/renters/renters.service.js";
import { renterCreateSchema, renterListFilterSchema, renterUpdateSchema } from "../../src/modules/renters/renters.validation.js";
import { inRollback, prisma, tenantFixture, type Tx } from "../helpers/db.js";

before(() => setNidKeyringForTests({ currentId: 1, keys: { 1: randomBytes(32).toString("hex") } }));
after(async () => {
  setNidKeyringForTests(null);
  await prisma.$disconnect();
});

const NID = "19901234567890123";
const codeOf = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e as { code?: string }).code ?? String(e));
const addRenter = (tx: Tx, actor: TenantActor, name: string, phone: string, extra: Record<string, unknown> = {}) =>
  createRenter(tx, actor, renterCreateSchema.parse({ fullName: name, phone, ...extra }));
const list = (tx: Tx, actor: TenantActor, query: Record<string, unknown> = {}, filter: Record<string, unknown> = {}) =>
  listRenters(tx, actor, parseListQuery(query, ["fullName"], "fullName", "asc"), renterListFilterSchema.parse(filter));

/** property + space + ACTIVE agreement (Agreement module আসার আগে সরাসরি সারি দিয়ে)। */
async function lease(tx: Tx, actor: TenantActor, renterId: string, propertyName: string) {
  const p = await createProperty(tx, actor, propertyCreateSchema.parse({ name: propertyName, address: "Dhaka" }));
  const s = await tx.space.create({ data: { tenantId: actor.tenantId, propertyId: p.id, code: "A1", type: "FLAT", status: "OCCUPIED" } });
  const a = await tx.agreement.create({
    data: {
      tenantId: actor.tenantId,
      propertyId: p.id,
      renterId,
      number: `AG-${p.id.slice(-6)}`,
      status: "ACTIVE",
      startDate: new Date("2026-01-01"),
      billingDay: 1,
      createdById: actor.userId,
    },
  });
  await tx.agreementSpace.create({
    data: { tenantId: actor.tenantId, agreementId: a.id, spaceId: s.id, rentAmount: 15000, fromDate: new Date("2026-01-01"), isActive: true },
  });
  return { property: p, space: s, agreement: a };
}

describe("renters", () => {
  it("stores the NID only encrypted, exposes last 4, and reveals with an audit trail", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const created = await addRenter(tx, owner, "Karim Uddin", "01712345678", { nid: "১৯৯০ ১২৩৪ ৫৬৭৮ ৯০১২৩" });
      // DB তে সরাসরি দেখা: কোনো কলামে plaintext NID নেই
      const [raw] = await tx.$queryRaw<{ row: string; enc: Buffer }[]>`
        SELECT row_to_json(r)::text AS row, nid_enc AS enc FROM renters r WHERE id = ${created.id}::uuid`;
      const revealed = await revealRenterNid(tx, owner, created.id);
      const audits = await tx.auditLog.findMany({ where: { entityId: created.id }, select: { action: true, after: true } });
      return { created, raw, revealed, audits };
    });
    assert.equal(r.created.phone, "+8801712345678");
    assert.equal(r.created.nidLast4, "0123");
    assert.equal("nidEnc" in r.created, false, "API never returns the ciphertext");
    assert.equal(r.raw.row.includes(NID), false, "plaintext NID must not be stored");
    assert.equal(Buffer.from(r.raw.enc).includes(Buffer.from(NID)), false);
    assert.equal(r.revealed.nid, NID);
    assert.deepEqual(r.audits.map((a) => a.action).sort(), ["renter.create", "renter.nid.reveal"]);
    assert.equal(JSON.stringify(r.audits).includes(NID), false, "audit must not contain the NID");
    assert.equal(JSON.stringify(r.audits).includes("+8801712345678"), false, "audit masks the phone");
  });

  it("returns 409 with the existing renter for a duplicate phone (in any format)", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const first = await addRenter(tx, owner, "First", "01712345678");
      const dup = await createRenter(tx, owner, renterCreateSchema.parse({ fullName: "Second", phone: "+880 1712-345678" })).catch((e) => e);
      return { firstId: first.id, code: dup.code, ext: dup.extensions };
    });
    assert.equal(r.code, "ERR_RENTER_PHONE_EXISTS");
    assert.deepEqual(r.ext, { existingRenterId: r.firstId });
  });

  it("updates fields, can clear the NID, and searches by name or local phone", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const k = await addRenter(tx, owner, "Karim Uddin", "01712345678", { nid: "1234567890" });
      await addRenter(tx, owner, "Rahim Mia", "01898765432");
      const updated = await updateRenter(tx, owner, k.id, renterUpdateSchema.parse({ occupation: "Teacher", nid: null }));
      const enc = await tx.renter.findUniqueOrThrow({ where: { id: k.id }, select: { nidEnc: true } });
      return {
        updated,
        encCleared: enc.nidEnc === null,
        byName: (await list(tx, owner, { search: "karim" })).data.map((x) => x.fullName),
        byPhone: (await list(tx, owner, { search: "01898" })).data.map((x) => x.fullName),
        noNid: await codeOf(revealRenterNid(tx, owner, k.id)),
      };
    });
    assert.equal(r.updated.occupation, "Teacher");
    assert.equal(r.updated.nidLast4, null);
    assert.equal(r.encCleared, true);
    assert.deepEqual(r.byName, ["Karim Uddin"]);
    assert.deepEqual(r.byPhone, ["Rahim Mia"]);
    assert.equal(r.noNid, "ERR_RENTER_NO_NID");
  });

  it("shows running spaces and outstanding dues", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const k = await addRenter(tx, owner, "Karim", "01712345678");
      const { property, agreement } = await lease(tx, owner, k.id, "Rahman Villa");
      await tx.invoice.create({
        data: {
          tenantId: owner.tenantId, propertyId: property.id, agreementId: agreement.id, renterId: k.id,
          status: "PARTIALLY_PAID", number: "INV-TEST-1", issueDate: new Date("2026-11-01"),
          periodStart: new Date("2026-11-01"), periodEnd: new Date("2026-11-30"),
          dueDate: new Date("2026-11-07"), subtotal: 15000, total: 15000, paidAmount: 5000,
        },
      });
      return { detail: await getRenter(tx, owner, k.id), active: (await list(tx, owner, {}, { occupancy: "active" })).meta.total };
    });
    assert.equal(r.detail.outstanding, "10000.00");
    assert.deepEqual(r.detail.activeSpaces.map((s: { code: string; property: { name: string } }) => `${s.property.name}/${s.code}`), ["Rahman Villa/A1"]);
    assert.equal(r.detail.agreements.length, 1);
    assert.equal(r.active, 1);
  });

  it("a scoped manager sees renters on their properties plus unassigned ones", async () => {
    const r = await inRollback(async (tx) => {
      const { owner, manager } = await tenantFixture(tx);
      const mineR = await addRenter(tx, owner, "On mine", "01711111111");
      const theirsR = await addRenter(tx, owner, "On theirs", "01722222222");
      await addRenter(tx, owner, "Unassigned", "01733333333");
      const mine = await lease(tx, owner, mineR.id, "Mine");
      await lease(tx, owner, theirsR.id, "Theirs");
      const scoped: TenantActor = { ...manager, scope: { all: false, ids: [mine.property.id] } };
      return {
        names: (await list(tx, scoped)).data.map((x) => x.fullName),
        direct: await codeOf(getRenter(tx, scoped, theirsR.id)),
        reveal: await codeOf(revealRenterNid(tx, scoped, theirsR.id)),
      };
    });
    assert.deepEqual(r.names, ["On mine", "Unassigned"]);
    assert.equal(r.direct, "ERR_RENTER_NOT_FOUND");
    assert.equal(r.reveal, "ERR_RENTER_NOT_FOUND");
  });

  it("deletes only renters without history, wiping the NID and freeing the phone", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const fresh = await addRenter(tx, owner, "Fresh", "01712345678", { nid: "1234567890" });
      const leased = await addRenter(tx, owner, "Leased", "01812345678");
      await lease(tx, owner, leased.id, "Plaza");
      const blocked = await codeOf(deleteRenter(tx, owner, leased.id));
      await deleteRenter(tx, owner, fresh.id);
      const row = await tx.renter.findUniqueOrThrow({ where: { id: fresh.id }, select: { nidEnc: true, nidLast4: true, deletedAt: true } });
      const reuse = await codeOf(addRenter(tx, owner, "New", "01712345678"));
      return { blocked, wiped: row.nidEnc === null && row.nidLast4 === null && row.deletedAt !== null, reuse };
    });
    assert.deepEqual(r, { blocked: "ERR_RENTER_HAS_HISTORY", wiped: true, reuse: "ok" });
  });
});
