import { Router, type Request } from "express";
import { z } from "zod";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { createBuilding, createFloor, deleteBuilding, deleteFloor, setupFloors, updateBuilding, updateFloor } from "./buildings.service.js";
import { buildingCreateSchema, buildingUpdateSchema, floorCreateSchema, floorSetupSchema, floorUpdateSchema } from "./buildings.validation.js";

// /api/v1/buildings ও /api/v1/floors। তালিকা/ট্রি: GET /api/v1/properties/:id (buildings + floors সহ)।
// আলাদা permission নেই: property.edit দিয়ে কাঠামো বদলানো।
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const edit = [requireTenantPermission("property.edit"), requireTrustedOrigin];

const BUILDING_NAME_TAKEN = { code: "ERR_BUILDING_NAME_TAKEN", detail: "This property already has a building with that name." };
const FLOOR_LEVEL_TAKEN = { code: "ERR_FLOOR_LEVEL_TAKEN", detail: "This building already has a floor at that level." };

function base() {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.use(resolveTenantContext, requireTenantSession);
  return router;
}

export const buildingsRouter = base();
buildingsRouter.post(
  "/",
  ...edit,
  tenantHandler((req, tx, actor) => createBuilding(tx, actor, buildingCreateSchema.parse(req.body)), { status: 201, conflict: BUILDING_NAME_TAKEN }),
);
buildingsRouter.patch(
  "/:id",
  ...edit,
  tenantHandler((req, tx, actor) => updateBuilding(tx, actor, id(req), buildingUpdateSchema.parse(req.body)), { conflict: BUILDING_NAME_TAKEN }),
);
buildingsRouter.delete("/:id", ...edit, tenantHandler((req, tx, actor) => deleteBuilding(tx, actor, id(req))));

export const floorsRouter = base();
floorsRouter.post(
  "/setup",
  ...edit,
  tenantHandler((req, tx, actor) => setupFloors(tx, actor, floorSetupSchema.parse(req.body)), { status: 201 }),
);
floorsRouter.post(
  "/",
  ...edit,
  tenantHandler((req, tx, actor) => createFloor(tx, actor, floorCreateSchema.parse(req.body)), { status: 201, conflict: FLOOR_LEVEL_TAKEN }),
);
floorsRouter.patch(
  "/:id",
  ...edit,
  tenantHandler((req, tx, actor) => updateFloor(tx, actor, id(req), floorUpdateSchema.parse(req.body)), { conflict: FLOOR_LEVEL_TAKEN }),
);
floorsRouter.delete("/:id", ...edit, tenantHandler((req, tx, actor) => deleteFloor(tx, actor, id(req))));
