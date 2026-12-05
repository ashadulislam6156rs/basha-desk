// Space service (Plan P2-03). Property scope parent property দিয়ে; প্যাকেজ লিমিট max_spaces।
// সব ফাংশন বাইরে থেকে পাওয়া tenant transaction এ চলে (common/tenant-handler.ts)।
import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { type ListQuery, paginationMeta } from "../../common/list-query.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";
import { assertWithinLimit, countTenantUsage } from "../platform-billing/entitlement.service.js";
import { findScopedProperty } from "../properties/properties.service.js";
import { isRemovableStatus, nextSpaceStatus, type SpaceAction, type SpaceStatus } from "./space-status.js";
import type { SpaceBulkCreateInput, SpaceCreateInput, SpaceListFilter, SpaceUpdateInput } from "./spaces.validation.js";

type Tx = Prisma.TransactionClient;

const spaceSelect = {
  id: true,
  propertyId: true,
  buildingId: true,
  floorId: true,
  spaceTypeTemplateId: true,
  code: true,
  type: true,
  status: true,
  areaSqft: true,
  defaultRent: true,
  defaultServiceCharge: true,
  attributes: true,
  isArchived: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  property: { select: { name: true, isArchived: true } },
  building: { select: { name: true } },
  floor: { select: { level: true, label: true } },
  spaceTypeTemplate: { select: { id: true, code: true, nameBn: true, nameEn: true } },
} satisfies Prisma.SpaceSelect;

type SpaceRow = Prisma.SpaceGetPayload<{ select: typeof spaceSelect }>;

const spacesUsed = async (tx: Tx, tenantId: string) => (await countTenantUsage(tx, tenantId)).max_spaces;

/** Scope এর বাইরে/মোছা হলে 404। */
async function findScopedSpace(tx: Tx, actor: TenantActor, spaceId: string): Promise<SpaceRow> {
  const space = await tx.space.findFirst({
    where: { id: spaceId, tenantId: actor.tenantId, deletedAt: null, property: { deletedAt: null } },
    select: spaceSelect,
  });
  if (!space || !canAccessProperty(actor.scope, space.propertyId)) {
    throw new AppError(404, "ERR_SPACE_NOT_FOUND", "Not Found", "Space not found.");
  }
  return space;
}

function assertEditable(space: SpaceRow) {
  if (space.property.isArchived) {
    throw new AppError(409, "ERR_PROPERTY_ARCHIVED", "Conflict", "Restore the property before changing its spaces.");
  }
  if (space.isArchived) {
    throw new AppError(409, "ERR_SPACE_ARCHIVED", "Conflict", "Restore the space before changing it.");
  }
}

/**
 * Building/Floor একই property র কি না যাচাই। শুধু floor দিলে building তার থেকে নেওয়া হয়।
 * null = সরিয়ে দাও, undefined = বদলায়নি।
 */
async function resolvePlacement(
  tx: Tx,
  tenantId: string,
  propertyId: string,
  buildingId: string | null | undefined,
  floorId: string | null | undefined,
) {
  let building = buildingId ?? null;
  if (floorId) {
    const floor = await tx.floor.findFirst({
      where: { id: floorId, tenantId, building: { propertyId, deletedAt: null } },
      select: { buildingId: true },
    });
    if (!floor) throw new AppError(422, "ERR_FLOOR_INVALID", "Validation Error", "Floor not found in this property.");
    if (building && building !== floor.buildingId) {
      throw new AppError(422, "ERR_PLACEMENT_MISMATCH", "Validation Error", "The floor belongs to a different building.");
    }
    building = floor.buildingId;
  } else if (building) {
    const exists = await tx.building.count({ where: { id: building, tenantId, propertyId, deletedAt: null } });
    if (!exists) throw new AppError(422, "ERR_BUILDING_INVALID", "Validation Error", "Building not found in this property.");
  }
  return { buildingId: building, floorId: floorId ?? null };
}

async function resolveTemplate(tx: Tx, tenantId: string, templateId: string | null | undefined, type: string) {
  if (templateId === undefined || templateId === null) return templateId;
  const template = await tx.spaceTypeTemplate.findFirst({ where: { id: templateId, tenantId, isActive: true }, select: { type: true } });
  if (!template || template.type !== type) throw new AppError(422, "ERR_SPACE_TYPE_TEMPLATE_INVALID", "Validation Error", "Select an active space type that matches this space.");
  return templateId;
}

const auditView = (s: { code: string; type: string; status: string; defaultRent: Prisma.Decimal; defaultServiceCharge: Prisma.Decimal }) => ({
  code: s.code,
  type: s.type,
  status: s.status,
  defaultRent: s.defaultRent.toString(),
  defaultServiceCharge: s.defaultServiceCharge.toString(),
});

export async function listSpaces(tx: Tx, actor: TenantActor, query: ListQuery, filter: SpaceListFilter) {
  const scoped = scopedPropertyIds(actor.scope);
  if (filter.propertyId && !canAccessProperty(actor.scope, filter.propertyId)) {
    return { data: [], meta: paginationMeta(query.page, query.pageSize, 0) };
  }
  const where: Prisma.SpaceWhereInput = {
    tenantId: actor.tenantId,
    deletedAt: null,
    property: { deletedAt: null, ...(filter.archived === "active" ? { isArchived: false } : {}) },
    ...(filter.propertyId ? { propertyId: filter.propertyId } : scoped ? { propertyId: scoped } : {}),
    ...(filter.buildingId ? { buildingId: filter.buildingId } : {}),
    ...(filter.floorId ? { floorId: filter.floorId } : {}),
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.type ? { type: filter.type } : {}),
    ...(filter.archived === "all" ? {} : { isArchived: filter.archived === "archived" }),
    ...(query.search ? { code: { contains: query.search, mode: "insensitive" } } : {}),
  };
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.SpaceOrderByWithRelationInput[];
  const [items, total] = await Promise.all([
    tx.space.findMany({ where, select: spaceSelect, orderBy, skip: query.skip, take: query.take }),
    tx.space.count({ where }),
  ]);
  return { data: items, meta: paginationMeta(query.page, query.pageSize, total) };
}

export const getSpace = findScopedSpace;

export async function createSpace(tx: Tx, actor: TenantActor, input: SpaceCreateInput, limitAlreadyChecked = false) {
  const property = await findScopedProperty(tx, actor, input.propertyId);
  if (property.isArchived) {
    throw new AppError(409, "ERR_PROPERTY_ARCHIVED", "Conflict", "Restore the property before adding spaces.");
  }
  if (!limitAlreadyChecked) await assertWithinLimit(tx, actor.tenantId, "max_spaces", () => spacesUsed(tx, actor.tenantId));
  const placement = await resolvePlacement(tx, actor.tenantId, input.propertyId, input.buildingId, input.floorId);
  const spaceTypeTemplateId = await resolveTemplate(tx, actor.tenantId, input.spaceTypeTemplateId, input.type);

  const space = await tx.space.create({
    data: {
      tenantId: actor.tenantId,
      propertyId: input.propertyId,
      ...placement,
      code: input.code,
      type: input.type,
      spaceTypeTemplateId: spaceTypeTemplateId ?? null,
      areaSqft: input.areaSqft ?? null,
      defaultRent: input.defaultRent,
      defaultServiceCharge: input.defaultServiceCharge,
      attributes: input.attributes,
    },
    select: spaceSelect,
  });
  await writeAudit(tx, actor, "space.create", "space", space.id, { after: { propertyId: space.propertyId, ...auditView(space) } });
  return space;
}

export async function createSpacesBulk(tx: Tx, actor: TenantActor, input: SpaceBulkCreateInput) {
  const count = input.entries.reduce((sum, entry) => sum + entry.count, 0);
  await assertWithinLimit(tx, actor.tenantId, "max_spaces", () => spacesUsed(tx, actor.tenantId), count);
  const property = await findScopedProperty(tx, actor, input.propertyId);
  if (property.isArchived) throw new AppError(409, "ERR_PROPERTY_ARCHIVED", "Conflict", "Restore the property before adding spaces.");
  const templates = await tx.spaceTypeTemplate.findMany({ where: { tenantId: actor.tenantId, id: { in: input.entries.map((entry) => entry.spaceTypeTemplateId) }, isActive: true } });
  const byId = new Map(templates.map((template) => [template.id, template]));
  const codes: string[] = [];
  const normalizedCodes = new Set<string>();
  const rows: Prisma.SpaceCreateManyInput[] = [];
  for (const entry of input.entries) {
    const template = byId.get(entry.spaceTypeTemplateId);
    if (!template) throw new AppError(422, "ERR_SPACE_TYPE_TEMPLATE_INVALID", "Validation Error", "একটি জায়গার ধরন আর সক্রিয় নেই।");
    const placement = await resolvePlacement(tx, actor.tenantId, input.propertyId, input.buildingId, entry.floorId);
    if (placement.buildingId !== input.buildingId) throw new AppError(422, "ERR_PLACEMENT_MISMATCH", "Validation Error", "Floorটি নির্বাচিত building-এর মধ্যে নেই।");
    for (let offset = 0; offset < entry.count; offset += 1) {
      let suffix = String(entry.startNumber + offset).padStart(entry.padding, "0");
      if (entry.suffixMode === "letter") {
        let index = entry.startNumber + offset;
        suffix = "";
        do {
          suffix = String.fromCharCode(65 + (index % 26)) + suffix;
          index = Math.floor(index / 26) - 1;
        } while (index >= 0);
      }
      const code = `${entry.codePrefix}${suffix}`;
      const normalizedCode = code.toLocaleLowerCase();
      if (normalizedCodes.has(normalizedCode)) throw new AppError(422, "ERR_SPACE_CODES_DUPLICATE", "Validation Error", `একই setup-এ code একাধিকবার আছে: ${code}`);
      normalizedCodes.add(normalizedCode);
      codes.push(code);
      rows.push({ tenantId: actor.tenantId, propertyId: input.propertyId, ...placement, code, type: template.type, spaceTypeTemplateId: template.id, areaSqft: entry.areaSqft ?? null, defaultRent: entry.defaultRent ?? Number(template.defaultRent), defaultServiceCharge: entry.defaultServiceCharge ?? Number(template.defaultServiceCharge), attributes: { ...(entry.shopName ? { shopName: entry.shopName } : {}), ...(entry.spaceName ? { spaceName: entry.spaceName } : {}) } });
    }
  }
  await tx.space.createMany({ data: rows });
  const spaces = await tx.space.findMany({ where: { tenantId: actor.tenantId, propertyId: input.propertyId, code: { in: codes } }, select: spaceSelect, orderBy: { code: "asc" } });
  await tx.auditLog.createMany({ data: spaces.map((space) => ({
    tenantId: actor.tenantId, userId: actor.userId, actorKind: "USER" as const, action: "space.create", entityType: "space", entityId: space.id,
    after: { propertyId: space.propertyId, ...auditView(space) }, ip: actor.ip ?? null, requestId: actor.requestId,
  })) });
  return { created: spaces.length, spaces };
}

export async function updateSpace(tx: Tx, actor: TenantActor, spaceId: string, input: SpaceUpdateInput) {
  const before = await findScopedSpace(tx, actor, spaceId);
  assertEditable(before);

  const data: Prisma.SpaceUncheckedUpdateManyInput = { version: { increment: 1 } };
  if (input.buildingId !== undefined || input.floorId !== undefined) {
    // শুধু floor দিলে building তার থেকে; শুধু building বদলালে পুরনো floor (অন্য building এর) বাদ
    const buildingId = input.buildingId === undefined ? (input.floorId ? undefined : before.buildingId) : input.buildingId;
    const floorId =
      input.floorId !== undefined ? input.floorId : input.buildingId === before.buildingId ? before.floorId : null;
    const placement = await resolvePlacement(tx, actor.tenantId, before.propertyId, buildingId, floorId);
    data.buildingId = placement.buildingId;
    data.floorId = placement.floorId;
  }
  for (const key of ["code", "type", "areaSqft", "defaultRent", "defaultServiceCharge", "attributes"] as const) {
    if (input[key] !== undefined) (data as Record<string, unknown>)[key] = input[key];
  }
  if (input.spaceTypeTemplateId !== undefined) {
    data.spaceTypeTemplateId = await resolveTemplate(tx, actor.tenantId, input.spaceTypeTemplateId, input.type ?? before.type) ?? null;
  } else if (input.type !== undefined && input.type !== before.type && before.spaceTypeTemplateId) {
    data.spaceTypeTemplateId = await resolveTemplate(tx, actor.tenantId, null, input.type) ?? null;
  }

  // version মিললেই শুধু লেখে: দুজন একসাথে সম্পাদনা করলে পরেরজন 409 পায়
  const written = await tx.space.updateMany({ where: { id: spaceId, version: input.version }, data });
  if (written.count !== 1) {
    throw new AppError(409, "ERR_SPACE_VERSION_CONFLICT", "Conflict", "Someone else changed this space. Reload and try again.");
  }
  const after = await findScopedSpace(tx, actor, spaceId);
  await writeAudit(tx, actor, "space.update", "space", spaceId, { before: auditView(before), after: auditView(after) });
  return after;
}

/**
 * Status বদল। Staff API শুধু manual action (reserve/release/maintenance) পাঠায়;
 * occupy/vacate Agreement module এই একই ফাংশন দিয়ে করবে।
 * `where status = from` দিয়ে লেখে, তাই দুটো সমান্তরাল বদলে একটা 409 পায়।
 */
export async function changeSpaceStatus(tx: Tx, actor: TenantActor, spaceId: string, action: SpaceAction, note?: string) {
  const space = await findScopedSpace(tx, actor, spaceId);
  assertEditable(space);
  const from = space.status as SpaceStatus;
  const to = nextSpaceStatus(from, action);
  const written = await tx.space.updateMany({
    where: { id: spaceId, status: from },
    data: { status: to, version: { increment: 1 } },
  });
  if (written.count !== 1) {
    throw new AppError(409, "ERR_SPACE_VERSION_CONFLICT", "Conflict", "The space status changed meanwhile. Reload and try again.");
  }
  await writeAudit(tx, actor, `space.${action}`, "space", spaceId, {
    before: { status: from },
    after: { status: to, ...(note ? { note } : {}) },
  });
  return findScopedSpace(tx, actor, spaceId);
}

/** চলমান (OCCUPIED) বা প্রতিশ্রুত (RESERVED) ভাড়া থাকলে আর্কাইভ নয়। */
export async function archiveSpace(tx: Tx, actor: TenantActor, spaceId: string) {
  const space = await findScopedSpace(tx, actor, spaceId);
  if (space.isArchived) throw new AppError(409, "ERR_SPACE_ARCHIVED", "Conflict", "The space is already archived.");
  if (!isRemovableStatus(space.status as SpaceStatus)) {
    throw new AppError(
      409,
      "ERR_SPACE_IN_USE",
      "Conflict",
      space.status === "OCCUPIED" ? "This space has a running agreement." : "Release the reservation before archiving.",
    );
  }
  await tx.space.update({ where: { id: spaceId }, data: { isArchived: true, version: { increment: 1 } } });
  await writeAudit(tx, actor, "space.archive", "space", spaceId, { before: { isArchived: false }, after: { isArchived: true } });
  return findScopedSpace(tx, actor, spaceId);
}

export async function restoreSpace(tx: Tx, actor: TenantActor, spaceId: string) {
  const space = await findScopedSpace(tx, actor, spaceId);
  if (!space.isArchived) throw new AppError(409, "ERR_SPACE_NOT_ARCHIVED", "Conflict", "The space is not archived.");
  if (space.property.isArchived) {
    throw new AppError(409, "ERR_PROPERTY_ARCHIVED", "Conflict", "Restore the property first.");
  }
  await assertWithinLimit(tx, actor.tenantId, "max_spaces", () => spacesUsed(tx, actor.tenantId));
  await tx.space.update({ where: { id: spaceId }, data: { isArchived: false, version: { increment: 1 } } });
  await writeAudit(tx, actor, "space.restore", "space", spaceId, { before: { isArchived: true }, after: { isArchived: false } });
  return findScopedSpace(tx, actor, spaceId);
}

/**
 * Soft delete — শুধু ইতিহাসহীন space (কখনো agreement/maintenance/meter হয়নি)।
 * ইতিহাস থাকলে আর্কাইভ করুন। code ও building/floor ছেড়ে দেয়, যাতে code আবার ব্যবহার
 * করা যায় এবং building/floor মোছায় বাধা না থাকে।
 */
export async function deleteSpace(tx: Tx, actor: TenantActor, spaceId: string) {
  const space = await findScopedSpace(tx, actor, spaceId);
  if (!isRemovableStatus(space.status as SpaceStatus)) {
    throw new AppError(409, "ERR_SPACE_IN_USE", "Conflict", "Spaces that are occupied or reserved cannot be deleted.");
  }
  const [agreements, maintenance, meters] = await Promise.all([
    tx.agreementSpace.count({ where: { tenantId: actor.tenantId, spaceId } }),
    tx.maintenanceRequest.count({ where: { tenantId: actor.tenantId, spaceId } }),
    tx.utilityMeter.count({ where: { tenantId: actor.tenantId, spaceId } }),
  ]);
  if (agreements + maintenance + meters > 0) {
    throw new AppError(409, "ERR_SPACE_HAS_HISTORY", "Conflict", "This space has agreement, maintenance or meter history. Archive it instead.");
  }
  await tx.space.update({
    where: { id: spaceId },
    data: { deletedAt: new Date(), code: `${space.code}~deleted-${spaceId.slice(-8)}`, buildingId: null, floorId: null },
  });
  await writeAudit(tx, actor, "space.delete", "space", spaceId, { before: { propertyId: space.propertyId, ...auditView(space) } });
}
