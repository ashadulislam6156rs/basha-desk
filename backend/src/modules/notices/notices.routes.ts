import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { noticeCreateSchema, noticeListFilterSchema, noticeUpdateSchema } from "./notices.validation.js";
import { createNotice, deleteNotice, getNotice, listNotices, sendNotice, updateNotice } from "./notices.service.js";

// /api/v1/notices — notice.view/create/edit/delete; পাঠানো (send) = notice.create
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);

export const noticesRouter = Router();
noticesRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
noticesRouter.use(resolveTenantContext, requireTenantSession);

noticesRouter.get(
  "/",
  ...can("notice.view"),
  tenantHandler((req, tx, actor) => listNotices(tx, actor, parseListQuery(req.query, ["createdAt", "sentAt", "title"], "createdAt"), noticeListFilterSchema.parse(req.query)), { raw: true }),
);
noticesRouter.post("/", ...can("notice.create", true), tenantHandler((req, tx, actor) => createNotice(tx, actor, noticeCreateSchema.parse(req.body)), { status: 201 }));
noticesRouter.get("/:id", ...can("notice.view"), tenantHandler((req, tx, actor) => getNotice(tx, actor, id(req))));
noticesRouter.patch("/:id", ...can("notice.edit", true), tenantHandler((req, tx, actor) => updateNotice(tx, actor, id(req), noticeUpdateSchema.parse(req.body))));
noticesRouter.post("/:id/send", ...can("notice.create", true), tenantHandler((req, tx, actor) => sendNotice(tx, actor, id(req))));
noticesRouter.delete("/:id", ...can("notice.delete", true), tenantHandler((req, tx, actor) => deleteNotice(tx, actor, id(req))));
