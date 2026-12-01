// Property service integration (Plan P2-01). আসল DB, প্রতিটি কেস rollback।
//   npm run test:integration
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { parseListQuery } from "../../src/common/list-query.js";
import type { TenantActor } from "../../src/common/tenant-actor.js";
import {
  archiveProperty,
  createProperty,
  deleteProperty,
  getProperty,
  listProperties,
  restoreProperty,
  updateProperty,
} from "../../src/modules/properties/properties.service.js";
import { propertyCreateSchema, propertyListFilterSchema } from "../../src/modules/properties/properties.validation.js";
import { inRollback, prisma, tenantFixture, type Tx } from "../helpers/db.js";

after(async () => {
  await prisma.$disconnect();
});

const input = (name: string, extra: Record<string, unknown> = {}) =>
  propertyCreateSchema.parse({ name, address: "House 1, Road 2, Dhanmondi", ...extra });
const listAll = (tx: Tx, actor: TenantActor, status: "active" | "archived" | "all" = "active") =>
  listProperties(tx, actor, parseListQuery({}, ["name", "createdAt"], "name", "asc"), propertyListFilterSchema.parse({ status }));
const errCode = (code: string) => (e: unknown) => (e as { code?: string }).code === code;

describe("properties", () => {
  it("creates, reads and lists with space counts and an audit entry", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await createProperty(tx, owner, input("Rahman Villa", { code: "rv-01", district: "Dhaka" }));
      await tx.space.createMany({
        data: [
          { tenantId: owner.tenantId, propertyId: p.id, code: "A1", type: "FLAT", status: "OCCUPIED" },
          { tenantId: owner.tenantId, propertyId: p.id, code: "A2", type: "FLAT" },
        ],
      });
      return {
        created: p,
        detail: await getProperty(tx, owner, p.id),
        list: await listAll(tx, owner),
        audits: await tx.auditLog.count({ where: { entityId: p.id, action: "property.create" } }),
      };
    });
    assert.equal(r.created.code, "RV-01", "code is upper-cased");
    assert.deepEqual(r.detail.spaceCounts, { total: 2, VACANT: 1, OCCUPIED: 1, RESERVED: 0, MAINTENANCE: 0 });
    assert.equal(r.list.meta.total, 1);
    assert.equal(r.list.data[0].spaceCounts.total, 2);
    assert.equal(r.audits, 1);
  });

  it("enforces the plan's max_properties, counting restores but not archived ones", async () => {
    await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx, { planCode: "STARTER" }); // STARTER: 3 property
      const [a] = [await createProperty(tx, owner, input("P1")), await createProperty(tx, owner, input("P2")), await createProperty(tx, owner, input("P3"))];
      await assert.rejects(createProperty(tx, owner, input("P4")), errCode("ERR_PLAN_LIMIT_REACHED"));

      await archiveProperty(tx, owner, a.id); // আর্কাইভ লিমিটে গোনা হয় না
      await createProperty(tx, owner, input("P4"));
      await assert.rejects(restoreProperty(tx, owner, a.id), errCode("ERR_PLAN_LIMIT_REACHED"));
    });
  });

  it("blocks writes once the trial and grace period have ended", async () => {
    await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx, { trialEndsAt: new Date(Date.now() - 60 * 24 * 3600 * 1000) });
      await assert.rejects(createProperty(tx, owner, input("Late")), errCode("ERR_TRIAL_EXPIRED"));
    });
  });

  it("limits a scoped manager to assigned properties and auto-scopes what they create", async () => {
    const r = await inRollback(async (tx) => {
      const { owner, manager } = await tenantFixture(tx);
      const ownersProp = await createProperty(tx, owner, input("Owner's"));
      const before = await listAll(tx, manager);
      const hidden = await getProperty(tx, manager, ownersProp.id).then(() => "visible", (e) => (e as { code: string }).code);

      const mine = await createProperty(tx, manager, input("Manager's"));
      const scoped: TenantActor = { ...manager, scope: { all: false, ids: [mine.id] } }; // পরের request এ যেমন লোড হবে
      const scopeRows = await tx.membershipPropertyScope.count({ where: { membershipId: manager.membershipId, propertyId: mine.id } });
      const after = await listAll(tx, scoped);
      const editOwners = await updateProperty(tx, scoped, ownersProp.id, { name: "x" }).then(() => "edited", (e) => (e as { code: string }).code);
      return { before: before.meta.total, hidden, scopeRows, after: after.data.map((p) => p.name), editOwners };
    });
    assert.equal(r.before, 0);
    assert.equal(r.hidden, "ERR_PROPERTY_NOT_FOUND");
    assert.equal(r.scopeRows, 1);
    assert.deepEqual(r.after, ["Manager's"]);
    assert.equal(r.editOwners, "ERR_PROPERTY_NOT_FOUND");
  });

  it("updates fields, audits the diff, and refuses edits while archived", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await createProperty(tx, owner, input("Old", { latitude: 23.75, longitude: 90.39 }));
      const updated = await updateProperty(tx, owner, p.id, { name: "New", latitude: null, longitude: null });
      const audit = await tx.auditLog.findFirstOrThrow({ where: { entityId: p.id, action: "property.update" } });
      await archiveProperty(tx, owner, p.id);
      const archivedEdit = await updateProperty(tx, owner, p.id, { name: "x" }).then(() => "edited", (e) => (e as { code: string }).code);
      return { updated, audit, archivedEdit };
    });
    assert.equal(r.updated.name, "New");
    assert.equal(r.updated.latitude, null);
    assert.deepEqual(r.audit.before, { name: "Old", latitude: "23.75", longitude: "90.39" });
    assert.deepEqual(r.audit.after, { name: "New", latitude: null, longitude: null });
    assert.equal(r.archivedEdit, "ERR_PROPERTY_ARCHIVED");
  });

  it("refuses to archive a property with occupied spaces", async () => {
    await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await createProperty(tx, owner, input("Busy"));
      await tx.space.create({ data: { tenantId: owner.tenantId, propertyId: p.id, code: "S1", type: "SHOP", status: "OCCUPIED" } });
      await assert.rejects(archiveProperty(tx, owner, p.id), errCode("ERR_PROPERTY_HAS_OCCUPIED_SPACES"));
    });
  });

  it("soft-deletes only empty properties and frees the code", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const empty = await createProperty(tx, owner, input("Empty", { code: "E1" }));
      const full = await createProperty(tx, owner, input("Full"));
      await tx.space.create({ data: { tenantId: owner.tenantId, propertyId: full.id, code: "X", type: "ROOM" } });

      await deleteProperty(tx, owner, empty.id);
      const notEmpty = await deleteProperty(tx, owner, full.id).then(() => "deleted", (e) => (e as { code: string }).code);
      const list = await listAll(tx, owner, "all");
      const reused = await createProperty(tx, owner, input("Empty again", { code: "E1" }));
      return { notEmpty, names: list.data.map((p) => p.name), reusedCode: reused.code };
    });
    assert.equal(r.notEmpty, "ERR_PROPERTY_NOT_EMPTY");
    assert.deepEqual(r.names, ["Full"]);
    assert.equal(r.reusedCode, "E1");
  });

  it("rejects a duplicate code within the tenant", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const { owner } = await tenantFixture(tx);
        await createProperty(tx, owner, input("One", { code: "DUP" }));
        await createProperty(tx, owner, input("Two", { code: "dup" }));
      }),
      (e: unknown) => (e as { code?: string }).code === "P2002",
    );
  });
});

describe("property validation", () => {
  it("requires latitude and longitude together", () => {
    assert.equal(propertyCreateSchema.safeParse({ name: "X Y", address: "Somewhere", latitude: 23.7 }).success, false);
  });
  it("treats blank optional strings as null", () => {
    const v = propertyCreateSchema.parse({ name: "X Y", address: "Somewhere", code: "  ", district: "" });
    assert.equal(v.code, null);
    assert.equal(v.district, null);
  });
});
