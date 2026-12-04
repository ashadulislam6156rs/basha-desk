import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import {
  archiveSpace,
  changeSpaceStatus,
  createSpace,
  createSpacesBulk,
  deleteSpace,
  getSpace,
  listSpaces,
  restoreSpace,
  updateSpace,
} from "./spaces.service.js";
import { spaceBulkCreateSchema, spaceCreateSchema, spaceListFilterSchema, spaceStatusChangeSchema, spaceUpdateSchema } from "./spaces.validation.js";

// /api/v1/spaces — permission (role) + parent property এর scope (service স্তরে)
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const CODE_TAKEN = { code: "ERR_SPACE_CODE_TAKEN", detail: "This property already has a space with that code." };
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);

export const spacesRouter = Router();
spacesRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
spacesRouter.use(resolveTenantContext, requireTenantSession);

spacesRouter.get(
  "/",
  ...can("space.view"),
  tenantHandler(
    (req, tx, actor) =>
      listSpaces(
        tx,
        actor,
        parseListQuery(req.query, ["code", "type", "status", "defaultRent", "createdAt"], "code", "asc"),
        spaceListFilterSchema.parse(req.query),
      ),
    { raw: true },
  ),
);
spacesRouter.post(
  "/bulk",
  ...can("space.create", true),
  tenantHandler((req, tx, actor) => createSpacesBulk(tx, actor, spaceBulkCreateSchema.parse(req.body)), { status: 201, conflict: CODE_TAKEN }),
);
spacesRouter.post(
  "/",
  ...can("space.create", true),
  tenantHandler((req, tx, actor) => createSpace(tx, actor, spaceCreateSchema.parse(req.body)), { status: 201, conflict: CODE_TAKEN }),
);
spacesRouter.get("/:id", ...can("space.view"), tenantHandler((req, tx, actor) => getSpace(tx, actor, id(req))));
spacesRouter.patch(
  "/:id",
  ...can("space.edit", true),
  tenantHandler((req, tx, actor) => updateSpace(tx, actor, id(req), spaceUpdateSchema.parse(req.body)), { conflict: CODE_TAKEN }),
);
// reserve / release / start_maintenance / end_maintenance
spacesRouter.post(
  "/:id/status",
  ...can("space.edit", true),
  tenantHandler((req, tx, actor) => {
    const input = spaceStatusChangeSchema.parse(req.body);
    return changeSpaceStatus(tx, actor, id(req), input.action, input.note);
  }),
);
spacesRouter.post("/:id/archive", ...can("space.archive", true), tenantHandler((req, tx, actor) => archiveSpace(tx, actor, id(req))));
spacesRouter.post(
  "/:id/restore",
  ...can("space.restore", true),
  tenantHandler((req, tx, actor) => restoreSpace(tx, actor, id(req))),
);
spacesRouter.delete("/:id", ...can("space.delete", true), tenantHandler((req, tx, actor) => deleteSpace(tx, actor, id(req))));
