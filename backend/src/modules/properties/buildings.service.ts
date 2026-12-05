// Building ও Floor (Plan P2-02). আলাদা permission নেই: দেখা property.view, বদলানো property.edit।
// Property scope parent property দিয়ে; আর্কাইভ করা property তে কাঠামো বদলানো যায় না।
import type { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { canAccessProperty, type TenantActor } from "../../common/tenant-actor.js";
import { findScopedProperty } from "./properties.service.js";
import type { BuildingCreateInput, BuildingUpdateInput, FloorCreateInput, FloorSetupInput, FloorUpdateInput } from "./buildings.validation.js";

type Tx = Prisma.TransactionClient;

const LIVE_SPACE: Prisma.SpaceWhereInput = { deletedAt: null };

async function assertPropertyEditable(tx: Tx, actor: TenantActor, propertyId: string) {
  const property = await findScopedProperty(tx, actor, propertyId);
  if (property.isArchived) {
    throw new AppError(409, "ERR_PROPERTY_ARCHIVED", "Conflict", "Restore the property before changing its buildings or floors.");
  }
  return property;
}

/** Scope এর বাইরে/মোছা হলে 404। */
export async function findScopedBuilding(tx: Tx, actor: TenantActor, buildingId: string) {
  const building = await tx.building.findFirst({
    where: { id: buildingId, tenantId: actor.tenantId, deletedAt: null, property: { deletedAt: null } },
    select: { id: true, propertyId: true, name: true, floorsCount: true },
  });
  if (!building || !canAccessProperty(actor.scope, building.propertyId)) {
    throw new AppError(404, "ERR_BUILDING_NOT_FOUND", "Not Found", "Building not found.");
  }
  return building;
}

async function findScopedFloor(tx: Tx, actor: TenantActor, floorId: string) {
  const floor = await tx.floor.findFirst({
    where: { id: floorId, tenantId: actor.tenantId, building: { deletedAt: null } },
    select: { id: true, level: true, label: true, buildingId: true, building: { select: { propertyId: true } } },
  });
  if (!floor || !canAccessProperty(actor.scope, floor.building.propertyId)) {
    throw new AppError(404, "ERR_FLOOR_NOT_FOUND", "Not Found", "Floor not found.");
  }
  return floor;
}

/**
 * এক সম্পত্তি = এক ভবন: সম্পত্তির মূল building (প্রথম জীবিতটি) ফেরত দেয়, না থাকলে সম্পত্তির নামেই তৈরি করে।
 * একই জমিতে আলাদা ভবন হলে সেটা আলাদা সম্পত্তি হিসেবে বানানো হয়।
 */
export async function ensurePrimaryBuilding(tx: Tx, actor: TenantActor, property: { id: string; name: string }) {
  const existing = await tx.building.findFirst({
    where: { tenantId: actor.tenantId, propertyId: property.id, deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, propertyId: true, name: true, floorsCount: true },
  });
  if (existing) return existing;
  const building = await tx.building.create({
    data: { tenantId: actor.tenantId, propertyId: property.id, name: property.name },
    select: { id: true, propertyId: true, name: true, floorsCount: true },
  });
  await writeAudit(tx, actor, "building.create", "building", building.id, {
    after: { propertyId: building.propertyId, name: building.name, primary: true },
  });
  return building;
}

/**
 * একবারে তলা সাজানো: উপরের ১..N তলা, নিচতলা (০), বেসমেন্ট (-১..-M)।
 * আগে থেকে থাকা তলা অপরিবর্তিত থাকে (skipDuplicates), তাই বারবার চালানো নিরাপদ।
 */
export async function setupFloors(tx: Tx, actor: TenantActor, input: FloorSetupInput) {
  const property = await assertPropertyEditable(tx, actor, input.propertyId);
  const building = await ensurePrimaryBuilding(tx, actor, property);
  const levels = [
    ...Array.from({ length: input.floorsAbove }, (_, i) => i + 1),
    ...(input.ground ? [0] : []),
    ...Array.from({ length: input.basements }, (_, i) => -(i + 1)),
  ];
  const created = levels.length
    ? await tx.floor.createMany({
        data: levels.map((level) => ({ tenantId: actor.tenantId, buildingId: building.id, level, label: null })),
        skipDuplicates: true,
      })
    : { count: 0 };
  if (input.floorsAbove > (building.floorsCount ?? 0)) {
    await tx.building.update({ where: { id: building.id }, data: { floorsCount: input.floorsAbove } });
  }
  await writeAudit(tx, actor, "floor.setup", "building", building.id, {
    after: { floorsAbove: input.floorsAbove, ground: input.ground, basements: input.basements, created: created.count },
  });
  return { buildingId: building.id, created: created.count };
}

export async function createBuilding(tx: Tx, actor: TenantActor, input: BuildingCreateInput) {
  await assertPropertyEditable(tx, actor, input.propertyId);
  const building = await tx.building.create({
    data: { tenantId: actor.tenantId, propertyId: input.propertyId, name: input.name, floorsCount: input.floorsCount ?? null },
    select: { id: true, propertyId: true, name: true, floorsCount: true },
  });
  if (input.autoCreateFloors && input.floorsCount) {
    await tx.floor.createMany({
      data: Array.from({ length: input.floorsCount }, (_, i) => ({
        tenantId: actor.tenantId,
        buildingId: building.id,
        level: i + 1,
        // label খালি: UI ব্যবহারকারীর ভাষায় level থেকে নাম বানায় ("৩ তলা" / "3rd floor")
        label: null,
      })),
    });
  }
  await writeAudit(tx, actor, "building.create", "building", building.id, {
    after: { propertyId: building.propertyId, name: building.name, floorsCount: building.floorsCount, autoCreateFloors: input.autoCreateFloors },
  });
  const floors = await tx.floor.findMany({
    where: { tenantId: actor.tenantId, buildingId: building.id },
    orderBy: { level: "asc" },
    select: { id: true, level: true, label: true },
  });
  return { ...building, floors };
}

export async function updateBuilding(tx: Tx, actor: TenantActor, buildingId: string, input: BuildingUpdateInput) {
  const before = await findScopedBuilding(tx, actor, buildingId);
  await assertPropertyEditable(tx, actor, before.propertyId);
  const after = await tx.building.update({
    where: { id: buildingId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.floorsCount !== undefined ? { floorsCount: input.floorsCount } : {}),
    },
    select: { id: true, propertyId: true, name: true, floorsCount: true },
  });
  await writeAudit(tx, actor, "building.update", "building", buildingId, {
    before: { name: before.name, floorsCount: before.floorsCount },
    after: { name: after.name, floorsCount: after.floorsCount },
  });
  return after;
}

/** শুধু space-হীন building মোছা যায়; তার floor গুলোও মোছে। নাম ছেড়ে দেয় যাতে আবার ব্যবহার করা যায়। */
export async function deleteBuilding(tx: Tx, actor: TenantActor, buildingId: string) {
  const building = await findScopedBuilding(tx, actor, buildingId);
  await assertPropertyEditable(tx, actor, building.propertyId);
  const spaces = await tx.space.count({ where: { tenantId: actor.tenantId, buildingId, ...LIVE_SPACE } });
  if (spaces > 0) {
    throw new AppError(409, "ERR_BUILDING_NOT_EMPTY", "Conflict", `${spaces} space(s) are in this building. Move or delete them first.`);
  }
  await tx.floor.deleteMany({ where: { tenantId: actor.tenantId, buildingId } });
  await tx.building.update({
    where: { id: buildingId },
    data: { deletedAt: new Date(), name: `${building.name} ~deleted-${buildingId.slice(-8)}` },
  });
  await writeAudit(tx, actor, "building.delete", "building", buildingId, { before: { name: building.name, propertyId: building.propertyId } });
}

export async function createFloor(tx: Tx, actor: TenantActor, input: FloorCreateInput) {
  const building = await findScopedBuilding(tx, actor, input.buildingId);
  await assertPropertyEditable(tx, actor, building.propertyId);
  const floor = await tx.floor.create({
    data: { tenantId: actor.tenantId, buildingId: building.id, level: input.level, label: input.label ?? null },
    select: { id: true, buildingId: true, level: true, label: true },
  });
  await writeAudit(tx, actor, "floor.create", "floor", floor.id, { after: { buildingId: floor.buildingId, level: floor.level, label: floor.label } });
  return floor;
}

export async function updateFloor(tx: Tx, actor: TenantActor, floorId: string, input: FloorUpdateInput) {
  const before = await findScopedFloor(tx, actor, floorId);
  await assertPropertyEditable(tx, actor, before.building.propertyId);
  const after = await tx.floor.update({
    where: { id: floorId },
    data: {
      ...(input.level !== undefined ? { level: input.level } : {}),
      ...(input.label !== undefined ? { label: input.label } : {}),
    },
    select: { id: true, buildingId: true, level: true, label: true },
  });
  await writeAudit(tx, actor, "floor.update", "floor", floorId, {
    before: { level: before.level, label: before.label },
    after: { level: after.level, label: after.label },
  });
  return after;
}

export async function deleteFloor(tx: Tx, actor: TenantActor, floorId: string) {
  const floor = await findScopedFloor(tx, actor, floorId);
  await assertPropertyEditable(tx, actor, floor.building.propertyId);
  const spaces = await tx.space.count({ where: { tenantId: actor.tenantId, floorId, ...LIVE_SPACE } });
  if (spaces > 0) {
    throw new AppError(409, "ERR_FLOOR_NOT_EMPTY", "Conflict", `${spaces} space(s) are on this floor. Move or delete them first.`);
  }
  await tx.floor.delete({ where: { id: floorId } });
  await writeAudit(tx, actor, "floor.delete", "floor", floorId, { before: { buildingId: floor.buildingId, level: floor.level, label: floor.label } });
}
