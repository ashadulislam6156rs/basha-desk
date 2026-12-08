import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { downloadHandler, rawFileBody, uploadedFile } from "../documents/documents.http.js";
import { removeStoredDocument } from "../documents/documents.storage.js";
import { runInTenant, tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import {
  maintenanceAssignSchema, maintenanceCommentSchema, maintenanceCreateSchema, maintenanceListFilterSchema, maintenanceStatusSchema, maintenanceUpdateSchema,
} from "./maintenance.validation.js";
import {
  addMaintenanceAttachment, addMaintenanceComment, getMaintenanceAttachment, listMaintenanceAttachments, removeMaintenanceAttachment, assignMaintenance, changeMaintenanceStatus, createMaintenance, deleteMaintenance, getMaintenance, listMaintenance, updateMaintenance,
} from "./maintenance.service.js";

// /api/v1/maintenance — maintenance.view/create/edit/delete/assign; status ও comment = edit
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);

export const maintenanceRouter = Router();
maintenanceRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
maintenanceRouter.use(resolveTenantContext, requireTenantSession);

maintenanceRouter.get(
  "/",
  ...can("maintenance.view"),
  tenantHandler((req, tx, actor) => listMaintenance(tx, actor, parseListQuery(req.query, ["createdAt", "updatedAt", "priority", "status"], "createdAt"), maintenanceListFilterSchema.parse(req.query)), { raw: true }),
);
maintenanceRouter.post("/", ...can("maintenance.create", true), tenantHandler((req, tx, actor) => createMaintenance(tx, actor, maintenanceCreateSchema.parse(req.body)), { status: 201 }));
maintenanceRouter.get("/:id", ...can("maintenance.view"), tenantHandler((req, tx, actor) => getMaintenance(tx, actor, id(req))));
maintenanceRouter.patch("/:id", ...can("maintenance.edit", true), tenantHandler((req, tx, actor) => updateMaintenance(tx, actor, id(req), maintenanceUpdateSchema.parse(req.body))));
maintenanceRouter.post("/:id/status", ...can("maintenance.edit", true), tenantHandler((req, tx, actor) => changeMaintenanceStatus(tx, actor, id(req), maintenanceStatusSchema.parse(req.body))));
maintenanceRouter.post("/:id/assign", ...can("maintenance.assign", true), tenantHandler((req, tx, actor) => assignMaintenance(tx, actor, id(req), maintenanceAssignSchema.parse(req.body))));
maintenanceRouter.post("/:id/comments", ...can("maintenance.edit", true), tenantHandler((req, tx, actor) => addMaintenanceComment(tx, actor, id(req), maintenanceCommentSchema.parse(req.body)), { status: 201 }));
maintenanceRouter.delete("/:id", ...can("maintenance.delete", true), tenantHandler((req, tx, actor) => deleteMaintenance(tx, actor, id(req))));

// ছবি/PDF সংযুক্তি (≤১০MB, সর্বোচ্চ ১০টি): application/octet-stream + x-document-name / x-document-mime header
maintenanceRouter.get("/:id/attachments", ...can("maintenance.view"), tenantHandler((req, tx, actor) => listMaintenanceAttachments(tx, actor, id(req))));
maintenanceRouter.post("/:id/attachments", ...can("maintenance.edit", true), rawFileBody, tenantHandler((req, tx, actor) => addMaintenanceAttachment(tx, actor, id(req), uploadedFile(req)), { status: 201 }));
maintenanceRouter.get("/:id/attachments/:attachmentId/download", ...can("maintenance.view"), downloadHandler((req, tx, actor) => getMaintenanceAttachment(tx, actor, id(req), z.string().uuid().parse(req.params.attachmentId))));
maintenanceRouter.delete("/:id/attachments/:attachmentId", ...can("maintenance.edit", true), async (req, res, next) => {
  try {
    const key = await runInTenant(req, res, (tx, actor) => removeMaintenanceAttachment(tx, actor, id(req), z.string().uuid().parse(req.params.attachmentId)));
    await removeStoredDocument(key);
    res.status(204).end();
  } catch (error) { next(error); }
});
