// Building/Floor (P2-02) ও Space (P2-03) integration। আসল DB, প্রতিটি কেস rollback।
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { parseListQuery } from "../../src/common/list-query.js";
import type { TenantActor } from "../../src/common/tenant-actor.js";
import { createBuilding, createFloor, deleteBuilding, deleteFloor } from "../../src/modules/properties/buildings.service.js";
import { buildingCreateSchema } from "../../src/modules/properties/buildings.validation.js";
import { archiveProperty, createProperty, getProperty, restoreProperty } from "../../src/modules/properties/properties.service.js";
import { propertyCreateSchema } from "../../src/modules/properties/properties.validation.js";
import {
  archiveSpace,
  changeSpaceStatus,
  createSpace,
  deleteSpace,
  getSpace,
  listSpaces,
  restoreSpace,
  updateSpace,
} from "../../src/modules/spaces/spaces.service.js";
import { spaceCreateSchema, spaceListFilterSchema, spaceUpdateSchema } from "../../src/modules/spaces/spaces.validation.js";
import { inRollback, prisma, tenantFixture, type Tx } from "../helpers/db.js";

after(async () => {
  await prisma.$disconnect();
});

const codeOf = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e as { code?: string }).code ?? String(e));
const newProperty = (tx: Tx, actor: TenantActor, name = "Rahman Villa") =>
  createProperty(tx, actor, propertyCreateSchema.parse({ name, address: "Road 2, Dhanmondi" }));
const newSpace = (tx: Tx, actor: TenantActor, propertyId: string, code: string, extra: Record<string, unknown> = {}) =>
  createSpace(tx, actor, spaceCreateSchema.parse({ propertyId, code, type: "FLAT", defaultRent: 15000, ...extra }));
const list = (tx: Tx, actor: TenantActor, filter: Record<string, unknown> = {}) =>
  listSpaces(tx, actor, parseListQuery({}, ["code"], "code", "asc"), spaceListFilterSchema.parse(filter));

describe("buildings & floors", () => {
  it("creates a building with auto floors and shows the tree on the property", async () => {
    const tree = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await newProperty(tx, owner);
      await createBuilding(tx, owner, buildingCreateSchema.parse({ propertyId: p.id, name: "Block A", floorsCount: 3, autoCreateFloors: true }));
      return (await getProperty(tx, owner, p.id)).buildings;
    });
    assert.equal(tree.length, 1);
    assert.deepEqual(tree[0].floorsByBuilding.map((f) => f.level), [1, 2, 3]);
  });

  it("refuses to delete a building or floor that still has spaces, then allows it once empty", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await newProperty(tx, owner);
      const b = await createBuilding(tx, owner, buildingCreateSchema.parse({ propertyId: p.id, name: "B" }));
      const f = await createFloor(tx, owner, { buildingId: b.id, level: 0, label: "Ground" });
      const s = await newSpace(tx, owner, p.id, "G1", { floorId: f.id });
      const blockedFloor = await codeOf(deleteFloor(tx, owner, f.id));
      const blockedBuilding = await codeOf(deleteBuilding(tx, owner, b.id));
      await deleteSpace(tx, owner, s.id); // building/floor ছেড়ে দেয়
      const floorOk = await codeOf(deleteFloor(tx, owner, f.id));
      const buildingOk = await codeOf(deleteBuilding(tx, owner, b.id));
      const again = await codeOf(createBuilding(tx, owner, buildingCreateSchema.parse({ propertyId: p.id, name: "B" })));
      return { blockedFloor, blockedBuilding, floorOk, buildingOk, again };
    });
    assert.deepEqual(r, {
      blockedFloor: "ERR_FLOOR_NOT_EMPTY",
      blockedBuilding: "ERR_BUILDING_NOT_EMPTY",
      floorOk: "ok",
      buildingOk: "ok",
      again: "ok",
    });
  });

  it("hides buildings of out-of-scope properties", async () => {
    const r = await inRollback(async (tx) => {
      const { owner, manager } = await tenantFixture(tx);
      const p = await newProperty(tx, owner);
      return codeOf(createBuilding(tx, manager, buildingCreateSchema.parse({ propertyId: p.id, name: "Sneaky" })));
    });
    assert.equal(r, "ERR_PROPERTY_NOT_FOUND");
  });
});

describe("spaces", () => {
  it("creates spaces with placement inferred from the floor", async () => {
    const s = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await newProperty(tx, owner);
      const b = await createBuilding(tx, owner, buildingCreateSchema.parse({ propertyId: p.id, name: "A", floorsCount: 2, autoCreateFloors: true }));
      return newSpace(tx, owner, p.id, "দোকান ৫", { type: "SHOP", floorId: b.floors[1].id, attributes: { meterNo: "M-77" } });
    });
    assert.equal(s.code, "দোকান ৫");
    assert.equal(s.building?.name, "A");
    assert.equal(s.floor?.level, 2);
    assert.equal(s.status, "VACANT");
    assert.equal(s.defaultRent.toString(), "15000");
  });

  it("rejects a floor from another property", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p1 = await newProperty(tx, owner, "One");
      const p2 = await newProperty(tx, owner, "Two");
      const b2 = await createBuilding(tx, owner, buildingCreateSchema.parse({ propertyId: p2.id, name: "X", floorsCount: 1, autoCreateFloors: true }));
      return codeOf(newSpace(tx, owner, p1.id, "S1", { floorId: b2.floors[0].id }));
    });
    assert.equal(r, "ERR_FLOOR_INVALID");
  });

  it("enforces max_spaces and frees space slots when a property is archived", async () => {
    const r = await inRollback(async (tx) => {
      const { owner, tenant } = await tenantFixture(tx);
      // ছোট লিমিটে টেস্ট: STARTER কে সাময়িকভাবে ২ space এ নামানো (rollback এ ফেরত)
      const plan = await tx.subscription.findFirstOrThrow({ where: { tenantId: tenant.id }, select: { planId: true } });
      await tx.planEntitlement.update({ where: { planId_key: { planId: plan.planId, key: "max_spaces" } }, data: { valueInt: 2 } });

      const p1 = await newProperty(tx, owner, "P1");
      await newSpace(tx, owner, p1.id, "A");
      await newSpace(tx, owner, p1.id, "B");
      const third = await codeOf(newSpace(tx, owner, p1.id, "C"));

      await archiveProperty(tx, owner, p1.id); // তার ২টা space লিমিট থেকে মুক্ত
      const p2 = await newProperty(tx, owner, "P2");
      await newSpace(tx, owner, p2.id, "A");
      const restoreBlocked = await codeOf(restoreProperty(tx, owner, p1.id)); // ফিরলে ৩টা হবে > ২
      return { third, restoreBlocked };
    });
    assert.deepEqual(r, { third: "ERR_PLAN_LIMIT_REACHED", restoreBlocked: "ERR_PLAN_LIMIT_REACHED" });
  });

  it("walks the status machine and audits every transition", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await newProperty(tx, owner);
      const s = await newSpace(tx, owner, p.id, "A1");
      const steps = [];
      for (const action of ["reserve", "start_maintenance", "end_maintenance"] as const) {
        steps.push((await changeSpaceStatus(tx, owner, s.id, action)).status);
      }
      const badRelease = await codeOf(changeSpaceStatus(tx, owner, s.id, "release"));
      await changeSpaceStatus(tx, owner, s.id, "occupy"); // Agreement module যেমন করবে
      const manualOut = await codeOf(changeSpaceStatus(tx, owner, s.id, "start_maintenance"));
      const archiveOccupied = await codeOf(archiveSpace(tx, owner, s.id));
      const audits = await tx.auditLog.count({ where: { entityId: s.id, action: { startsWith: "space." } } });
      return { steps, badRelease, manualOut, archiveOccupied, audits };
    });
    assert.deepEqual(r.steps, ["RESERVED", "MAINTENANCE", "VACANT"]);
    assert.equal(r.badRelease, "ERR_INVALID_STATE");
    assert.equal(r.manualOut, "ERR_INVALID_STATE");
    assert.equal(r.archiveOccupied, "ERR_SPACE_IN_USE");
    assert.equal(r.audits, 5); // create + ৪টা status বদল
  });

  it("detects concurrent edits through the version number", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await newProperty(tx, owner);
      const s = await newSpace(tx, owner, p.id, "A1");
      const first = await updateSpace(tx, owner, s.id, spaceUpdateSchema.parse({ version: s.version, defaultRent: 18000 }));
      const stale = await codeOf(updateSpace(tx, owner, s.id, spaceUpdateSchema.parse({ version: s.version, defaultRent: 1 })));
      return { firstVersion: first.version, rent: first.defaultRent.toString(), stale };
    });
    assert.deepEqual(r, { firstVersion: 2, rent: "18000", stale: "ERR_SPACE_VERSION_CONFLICT" });
  });

  it("moving a space to another building drops its old floor", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await newProperty(tx, owner);
      const a = await createBuilding(tx, owner, buildingCreateSchema.parse({ propertyId: p.id, name: "A", floorsCount: 1, autoCreateFloors: true }));
      const b = await createBuilding(tx, owner, buildingCreateSchema.parse({ propertyId: p.id, name: "B" }));
      const s = await newSpace(tx, owner, p.id, "X", { floorId: a.floors[0].id });
      const moved = await updateSpace(tx, owner, s.id, spaceUpdateSchema.parse({ version: s.version, buildingId: b.id }));
      return { building: moved.building?.name, floor: moved.floorId };
    });
    assert.deepEqual(r, { building: "B", floor: null });
  });

  it("archives, restores and soft-deletes with the right guards", async () => {
    const r = await inRollback(async (tx) => {
      const { owner } = await tenantFixture(tx);
      const p = await newProperty(tx, owner);
      const s = await newSpace(tx, owner, p.id, "A1");
      await archiveSpace(tx, owner, s.id);
      const editArchived = await codeOf(updateSpace(tx, owner, s.id, spaceUpdateSchema.parse({ version: 2, defaultRent: 1 })));
      const activeList = (await list(tx, owner)).meta.total;
      await restoreSpace(tx, owner, s.id);
      await deleteSpace(tx, owner, s.id);
      const gone = await codeOf(getSpace(tx, owner, s.id));
      const reuse = await codeOf(newSpace(tx, owner, p.id, "A1"));
      return { editArchived, activeList, gone, reuse };
    });
    assert.deepEqual(r, { editArchived: "ERR_SPACE_ARCHIVED", activeList: 0, gone: "ERR_SPACE_NOT_FOUND", reuse: "ok" });
  });

  it("scopes spaces to the manager's properties", async () => {
    const r = await inRollback(async (tx) => {
      const { owner, manager } = await tenantFixture(tx);
      const mine = await newProperty(tx, manager, "Mine");
      const theirs = await newProperty(tx, owner, "Theirs");
      const scoped: TenantActor = { ...manager, scope: { all: false, ids: [mine.id] } };
      await newSpace(tx, owner, mine.id, "M1");
      const hidden = await newSpace(tx, owner, theirs.id, "T1");
      return {
        listed: (await list(tx, scoped)).data.map((s) => s.code),
        byOtherProperty: (await list(tx, scoped, { propertyId: theirs.id })).meta.total,
        direct: await codeOf(getSpace(tx, scoped, hidden.id)),
        create: await codeOf(newSpace(tx, scoped, theirs.id, "T2")),
      };
    });
    assert.deepEqual(r, { listed: ["M1"], byOtherProperty: 0, direct: "ERR_SPACE_NOT_FOUND", create: "ERR_PROPERTY_NOT_FOUND" });
  });

  it("rejects a duplicate code in the same property", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const { owner } = await tenantFixture(tx);
        const p = await newProperty(tx, owner);
        await newSpace(tx, owner, p.id, "A1");
        await newSpace(tx, owner, p.id, "A1");
      }),
      (e: unknown) => (e as { code?: string }).code === "P2002",
    );
  });
});
