import { Router, type Request } from "express";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";

const TYPES = ["FLAT", "SHOP", "PARKING", "ROOM", "SEAT", "OTHER"] as const;
const money = z.coerce.number().min(0).max(1_000_000_000).refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6);
const templateId = (request: Request) => z.string().uuid().parse(request.params.id);
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,29}$/);

const defaults = [
  ["FLAT", "FLAT", "ফ্ল্যাট", "Flat"],
  ["SHOP", "SHOP", "দোকান", "Shop"],
  ["PARKING", "PARKING", "পার্কিং স্লট", "Parking slot"],
  ["ROOM", "ROOM", "রুম", "Room"],
  ["SEAT", "SEAT", "সিট", "Seat"],
  ["OTHER", "OTHER", "অন্যান্য জায়গা", "Other space"],
] as const;

export const spaceTypesRouter = Router();
spaceTypesRouter.use((_request, response, next) => { response.setHeader("Cache-Control", "no-store"); next(); });
spaceTypesRouter.use(resolveTenantContext, requireTenantSession);

spaceTypesRouter.get("/", requireTenantPermission("space.view"), tenantHandler(async (_request, tx, actor) => {
  await tx.spaceTypeTemplate.createMany({
    data: defaults.map(([entryCode, type, nameBn, nameEn]) => ({ tenantId: actor.tenantId, code: entryCode, type, nameBn, nameEn, isSystem: true })),
    skipDuplicates: true,
  });
  return tx.spaceTypeTemplate.findMany({ where: { tenantId: actor.tenantId }, orderBy: [{ isSystem: "desc" }, { nameBn: "asc" }] });
}));

spaceTypesRouter.post("/", requireTenantPermission("space.create"), requireTrustedOrigin, tenantHandler(async (request, tx, actor) => {
  const input = z.object({ code, type: z.enum(TYPES), nameBn: z.string().trim().min(1).max(80), nameEn: z.string().trim().min(1).max(80), defaultRent: money.default(0), defaultServiceCharge: money.default(0) }).parse(request.body);
  const row = await tx.spaceTypeTemplate.create({ data: { ...input, tenantId: actor.tenantId } });
  await writeAudit(tx, actor, "space_type.create", "space_type_template", row.id, { after: { code: row.code, type: row.type, nameBn: row.nameBn, nameEn: row.nameEn } });
  return row;
}, { status: 201, conflict: { code: "ERR_SPACE_TYPE_CODE_TAKEN", detail: "এই জায়গার ধরনের code আগে থেকেই আছে।" } }));

spaceTypesRouter.patch("/:id", requireTenantPermission("space.edit"), requireTrustedOrigin, tenantHandler(async (request, tx, actor) => {
  const id = templateId(request);
  const input = z.object({ nameBn: z.string().trim().min(1).max(80).optional(), nameEn: z.string().trim().min(1).max(80).optional(), defaultRent: money.optional(), defaultServiceCharge: money.optional(), isActive: z.boolean().optional() }).refine((value) => Object.keys(value).length > 0).parse(request.body);
  const before = await tx.spaceTypeTemplate.findFirst({ where: { id, tenantId: actor.tenantId } });
  if (!before) throw new AppError(404, "ERR_SPACE_TYPE_NOT_FOUND", "Not Found", "Space type not found.");
  const row = await tx.spaceTypeTemplate.update({ where: { id }, data: input });
  await writeAudit(tx, actor, "space_type.update", "space_type_template", id, { before: { nameBn: before.nameBn, nameEn: before.nameEn, isActive: before.isActive }, after: { nameBn: row.nameBn, nameEn: row.nameEn, isActive: row.isActive } });
  return row;
}));
