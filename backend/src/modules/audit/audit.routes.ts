import { Router } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession } from "../auth/auth.middleware.js";
import { auditFacets, entityHistory, getAuditLog, listAuditLogs } from "./audit.service.js";

// /api/v1/audit-logs — শুধু পড়া (audit_log.view); লগ লেখা হয় ব্যবসায়িক কাজের সাথে, API দিয়ে নয়
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).transform((v) => new Date(`${v}T00:00:00Z`));
const filterSchema = z.object({
  userId: z.string().uuid().optional(),
  actorKind: z.enum(["USER", "SYSTEM", "SUPPORT"]).optional(),
  action: z.string().trim().max(80).optional(),
  entityType: z.string().trim().max(60).optional(),
  entityId: z.string().trim().max(80).optional(),
  from: day.optional(),
  to: day.optional(),
});
const entitySchema = z.object({ type: z.string().trim().min(1).max(60), id: z.string().trim().min(1).max(80) });

export const auditRouter = Router();
auditRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
auditRouter.use(resolveTenantContext, requireTenantSession, requireTenantPermission("audit_log.view"));

auditRouter.get("/", tenantHandler((req, tx, actor) => listAuditLogs(tx, actor.tenantId, parseListQuery(req.query, ["createdAt"], "createdAt"), filterSchema.parse(req.query)), { raw: true }));
auditRouter.get("/facets", tenantHandler((_req, tx, actor) => auditFacets(tx, actor.tenantId)));
auditRouter.get("/entity/:type/:id", tenantHandler((req, tx, actor) => { const p = entitySchema.parse(req.params); return entityHistory(tx, actor.tenantId, p.type, p.id); }));
auditRouter.get("/:id", tenantHandler((req, tx, actor) => getAuditLog(tx, actor.tenantId, z.string().uuid().parse(req.params.id))));
