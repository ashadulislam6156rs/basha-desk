import { Router } from "express";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import {
  propertyArchiveController,
  propertyCreateController,
  propertyDeleteController,
  propertyGetController,
  propertyListController,
  propertyRestoreController,
  propertyUpdateController,
} from "./properties.controller.js";

// /api/v1/properties — permission (role) + property scope (service স্তরে) দুটোই লাগে
export const propertiesRouter = Router();

propertiesRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
propertiesRouter.use(resolveTenantContext, requireTenantSession);

propertiesRouter.get("/", requireTenantPermission("property.view"), propertyListController);
propertiesRouter.post("/", requireTenantPermission("property.create"), requireTrustedOrigin, propertyCreateController);
propertiesRouter.get("/:id", requireTenantPermission("property.view"), propertyGetController);
propertiesRouter.patch("/:id", requireTenantPermission("property.edit"), requireTrustedOrigin, propertyUpdateController);
propertiesRouter.post("/:id/archive", requireTenantPermission("property.archive"), requireTrustedOrigin, propertyArchiveController);
propertiesRouter.post("/:id/restore", requireTenantPermission("property.restore"), requireTrustedOrigin, propertyRestoreController);
propertiesRouter.delete("/:id", requireTenantPermission("property.delete"), requireTrustedOrigin, propertyDeleteController);
