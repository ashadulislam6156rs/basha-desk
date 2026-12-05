// Property service (Plan P2-01)
// সব ফাংশন বাইরে থেকে পাওয়া tenant transaction (RLS context সেট করা) এ চলে:
//   withTenantTransaction(actor.tenantId, (tx) => createProperty(tx, actor, input))
// এতে controller এক transaction এ রাখে, আর test rollback transaction এ চালাতে পারে।
import type { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { type ListQuery, paginationMeta } from "../../common/list-query.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";
import { assertWithinLimit, countTenantUsage } from "../platform-billing/entitlement.service.js";
import { ensurePrimaryBuilding } from "./buildings.service.js";
import type { PropertyCreateInput, PropertyListFilter, PropertyUpdateInput } from "./properties.validation.js";

type Tx = Prisma.TransactionClient;

const LIVE = { deletedAt: null } as const;
const ACTIVE_SPACE: Prisma.SpaceWhereInput = { isArchived: false, deletedAt: null };

const propertySelect = {
  id: true,
  name: true,
  code: true,
  portfolioId: true,
  division: true,
  district: true,
  upazila: true,
  address: true,
  latitude: true,
  longitude: true,
  notes: true,
  isArchived: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PropertySelect;

/** Scope এর বাইরে বা না থাকলে 404 (অন্য property আছে কি না ফাঁস না করতে 403 নয়)।
 * Building/Floor/Space ও এটা দিয়ে parent property যাচাই করে। */
export async function findScopedProperty(tx: Tx, actor: TenantActor, propertyId: string) {
  const property = canAccessProperty(actor.scope, propertyId)
    ? await tx.property.findFirst({
        where: { id: propertyId, tenantId: actor.tenantId, ...LIVE },
        select: propertySelect,
      })
    : null;
  if (!property) throw new AppError(404, "ERR_PROPERTY_NOT_FOUND", "Not Found", "Property not found.");
  return property;
}

async function assertPortfolio(tx: Tx, tenantId: string, portfolioId: string | null | undefined) {
  if (!portfolioId) return;
  const exists = await tx.portfolio.count({ where: { id: portfolioId, tenantId, ...LIVE } });
  if (!exists) throw new AppError(422, "ERR_PORTFOLIO_INVALID", "Validation Error", "Portfolio not found.");
}

const auditView = (p: { name: string; code: string | null; address: string; isArchived: boolean }) => ({
  name: p.name,
  code: p.code,
  address: p.address,
  isArchived: p.isArchived,
});

async function spaceCountsByStatus(tx: Tx, tenantId: string, propertyIds: string[]) {
  if (propertyIds.length === 0) return new Map<string, Record<string, number>>();
  const rows = await tx.space.groupBy({
    by: ["propertyId", "status"],
    where: { tenantId, propertyId: { in: propertyIds }, ...ACTIVE_SPACE },
    _count: { _all: true },
  });
  const map = new Map<string, Record<string, number>>();
  for (const r of rows) {
    const entry = map.get(r.propertyId) ?? { total: 0, VACANT: 0, OCCUPIED: 0, RESERVED: 0, MAINTENANCE: 0 };
    entry[r.status] = r._count._all;
    entry.total += r._count._all;
    map.set(r.propertyId, entry);
  }
  return map;
}

const emptyCounts = () => ({ total: 0, VACANT: 0, OCCUPIED: 0, RESERVED: 0, MAINTENANCE: 0 });

export async function listProperties(tx: Tx, actor: TenantActor, query: ListQuery, filter: PropertyListFilter) {
  const where: Prisma.PropertyWhereInput = {
    tenantId: actor.tenantId,
    ...LIVE,
    ...(scopedPropertyIds(actor.scope) ? { id: scopedPropertyIds(actor.scope) } : {}),
    ...(filter.status === "all" ? {} : { isArchived: filter.status === "archived" }),
    ...(filter.district ? { district: { equals: filter.district, mode: "insensitive" } } : {}),
    ...(filter.portfolioId ? { portfolioId: filter.portfolioId } : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { code: { contains: query.search, mode: "insensitive" } },
            { address: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.PropertyOrderByWithRelationInput[];
  const [items, total] = await Promise.all([
    tx.property.findMany({ where, select: propertySelect, orderBy, skip: query.skip, take: query.take }),
    tx.property.count({ where }),
  ]);
  const counts = await spaceCountsByStatus(tx, actor.tenantId, items.map((p) => p.id));
  return {
    data: items.map((p) => ({ ...p, spaceCounts: counts.get(p.id) ?? emptyCounts() })),
    meta: paginationMeta(query.page, query.pageSize, total),
  };
}

export async function getProperty(tx: Tx, actor: TenantActor, propertyId: string) {
  const property = await findScopedProperty(tx, actor, propertyId);
  const [buildings, counts] = await Promise.all([
    tx.building.findMany({
      where: { tenantId: actor.tenantId, propertyId, ...LIVE },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        floorsCount: true,
        floorsByBuilding: { orderBy: { level: "asc" }, select: { id: true, level: true, label: true } },
      },
    }),
    spaceCountsByStatus(tx, actor.tenantId, [propertyId]),
  ]);
  return { ...property, buildings, spaceCounts: counts.get(propertyId) ?? emptyCounts() };
}

export async function createProperty(tx: Tx, actor: TenantActor, input: PropertyCreateInput) {
  await assertWithinLimit(tx, actor.tenantId, "max_properties", async () => (await countTenantUsage(tx, actor.tenantId)).max_properties);
  await assertPortfolio(tx, actor.tenantId, input.portfolioId);

  const property = await tx.property.create({
    data: {
      tenantId: actor.tenantId,
      name: input.name,
      code: input.code ?? null,
      address: input.address,
      portfolioId: input.portfolioId ?? null,
      division: input.division ?? null,
      district: input.district ?? null,
      upazila: input.upazila ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      notes: input.notes ?? null,
    },
    select: propertySelect,
  });

  // নির্দিষ্ট property তে সীমিত কেউ (যেমন Manager) তৈরি করলে নিজের scope এ যোগ,
  // নইলে নিজের বানানো property নিজেই দেখতে পেত না
  if (!actor.scope.all) {
    await tx.membershipPropertyScope.create({
      data: { tenantId: actor.tenantId, membershipId: actor.membershipId, propertyId: property.id },
    });
  }

  await writeAudit(tx, actor, "property.create", "property", property.id, { after: auditView(property) });
  // এক সম্পত্তি = এক ভবন: সম্পত্তির নামেই মূল building, যাতে ব্যবহারকারীকে আলাদা করে building বানাতে না হয়
  const building = await ensurePrimaryBuilding(tx, actor, property);
  return {
    ...property,
    buildings: [{ id: building.id, name: building.name, floorsCount: building.floorsCount, floorsByBuilding: [] }],
    spaceCounts: emptyCounts(),
  };
}

export async function updateProperty(tx: Tx, actor: TenantActor, propertyId: string, input: PropertyUpdateInput) {
  const before = await findScopedProperty(tx, actor, propertyId);
  if (before.isArchived) {
    throw new AppError(409, "ERR_PROPERTY_ARCHIVED", "Conflict", "Restore the property before editing it.");
  }
  if (input.portfolioId !== undefined) await assertPortfolio(tx, actor.tenantId, input.portfolioId);

  const data: Prisma.PropertyUncheckedUpdateInput = {};
  for (const key of ["name", "code", "address", "portfolioId", "division", "district", "upazila", "latitude", "longitude", "notes"] as const) {
    if (input[key] !== undefined) (data as Record<string, unknown>)[key] = input[key];
  }
  const after = await tx.property.update({ where: { id: propertyId }, data, select: propertySelect });

  // একটাই building থাকলে সেটা সম্পত্তির নাম অনুসরণ করে
  if (input.name !== undefined && input.name !== before.name) {
    const buildings = await tx.building.findMany({ where: { tenantId: actor.tenantId, propertyId, ...LIVE }, select: { id: true } });
    if (buildings.length === 1) await tx.building.update({ where: { id: buildings[0].id }, data: { name: after.name } });
  }

  const changed = Object.keys(data);
  await writeAudit(tx, actor, "property.update", "property", propertyId, {
    before: Object.fromEntries(changed.map((k) => [k, jsonValue(before[k as keyof typeof before])])),
    after: Object.fromEntries(changed.map((k) => [k, jsonValue(after[k as keyof typeof after])])),
  });
  return after;
}

/** চলমান ভাড়া (OCCUPIED space) থাকলে আর্কাইভ নয় (AppFlow §4.4)। */
export async function archiveProperty(tx: Tx, actor: TenantActor, propertyId: string) {
  const property = await findScopedProperty(tx, actor, propertyId);
  if (property.isArchived) {
    throw new AppError(409, "ERR_PROPERTY_ARCHIVED", "Conflict", "The property is already archived.");
  }
  const occupied = await tx.space.count({
    where: { tenantId: actor.tenantId, propertyId, status: "OCCUPIED", ...ACTIVE_SPACE },
  });
  if (occupied > 0) {
    throw new AppError(
      409,
      "ERR_PROPERTY_HAS_OCCUPIED_SPACES",
      "Conflict",
      `${occupied} space(s) still have running agreements. End them before archiving.`,
    );
  }
  const updated = await tx.property.update({ where: { id: propertyId }, data: { isArchived: true }, select: propertySelect });
  await writeAudit(tx, actor, "property.archive", "property", propertyId, {
    before: { isArchived: false },
    after: { isArchived: true },
  });
  return updated;
}

/** আর্কাইভ থেকে ফেরালে property ও তার space গুলো আবার প্যাকেজ লিমিটে গোনা হয়। */
export async function restoreProperty(tx: Tx, actor: TenantActor, propertyId: string) {
  const property = await findScopedProperty(tx, actor, propertyId);
  if (!property.isArchived) {
    throw new AppError(409, "ERR_PROPERTY_NOT_ARCHIVED", "Conflict", "The property is not archived.");
  }
  await assertWithinLimit(tx, actor.tenantId, "max_properties", async () => (await countTenantUsage(tx, actor.tenantId)).max_properties);
  const returningSpaces = await tx.space.count({ where: { tenantId: actor.tenantId, propertyId, ...ACTIVE_SPACE } });
  if (returningSpaces > 0) {
    await assertWithinLimit(
      tx,
      actor.tenantId,
      "max_spaces",
      async () => (await countTenantUsage(tx, actor.tenantId)).max_spaces,
      returningSpaces,
    );
  }
  const updated = await tx.property.update({ where: { id: propertyId }, data: { isArchived: false }, select: propertySelect });
  await writeAudit(tx, actor, "property.restore", "property", propertyId, {
    before: { isArchived: true },
    after: { isArchived: false },
  });
  return updated;
}

/**
 * Soft delete — শুধু খালি property (কোনো building/space নেই, আর্কাইভ করাও না)।
 * ডাটা থাকলে আর্কাইভ করুন; ইতিহাস (invoice, payment) মুছে ফেলা যায় না।
 */
export async function deleteProperty(tx: Tx, actor: TenantActor, propertyId: string) {
  const property = await findScopedProperty(tx, actor, propertyId);
  const spaces = await tx.space.count({ where: { tenantId: actor.tenantId, propertyId, ...LIVE } });
  if (spaces > 0) {
    throw new AppError(409, "ERR_PROPERTY_NOT_EMPTY", "Conflict", `The property has ${spaces} space(s). Archive it instead.`);
  }
  // জায়গা-হীন সম্পত্তি: তার building (নিজে থেকে বানানো মূল ভবন সহ) ও তলাগুলোও যায়
  const buildingIds = (
    await tx.building.findMany({ where: { tenantId: actor.tenantId, propertyId, ...LIVE }, select: { id: true } })
  ).map((b) => b.id);
  if (buildingIds.length) {
    await tx.floor.deleteMany({ where: { tenantId: actor.tenantId, buildingId: { in: buildingIds } } });
    await tx.building.updateMany({ where: { tenantId: actor.tenantId, id: { in: buildingIds } }, data: { deletedAt: new Date() } });
  }
  // code null: soft-deleted সারি যেন একই code আবার ব্যবহারে বাধা না দেয়
  await tx.property.update({ where: { id: propertyId }, data: { deletedAt: new Date(), code: null } });
  await tx.membershipPropertyScope.deleteMany({ where: { tenantId: actor.tenantId, propertyId } });
  await writeAudit(tx, actor, "property.delete", "property", propertyId, { before: auditView(property) });
}

function jsonValue(v: unknown): Prisma.InputJsonValue | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object" && "toString" in (v as object)) return String(v); // Prisma.Decimal
  return v as Prisma.InputJsonValue;
}
