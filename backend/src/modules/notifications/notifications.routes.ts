import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { deleteNotification, listMyNotifications, markAllRead, markRead, unreadCount } from "./notifications.service.js";

// /api/v1/notifications — নিজের in-app notification; আলাদা permission লাগে না (শুধু লগইন)
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const filterSchema = z.object({ unread: z.enum(["true", "false"]).optional().transform((v) => v === "true") });

export const notificationsRouter = Router();
notificationsRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
notificationsRouter.use(resolveTenantContext, requireTenantSession);

notificationsRouter.get(
  "/",
  tenantHandler((req, tx, actor) => listMyNotifications(tx, actor, parseListQuery(req.query, ["createdAt"], "createdAt"), filterSchema.parse(req.query)), { raw: true }),
);
notificationsRouter.get("/unread-count", tenantHandler((_req, tx, actor) => unreadCount(tx, actor)));
notificationsRouter.post("/read-all", requireTrustedOrigin, tenantHandler((_req, tx, actor) => markAllRead(tx, actor)));
notificationsRouter.post("/:id/read", requireTrustedOrigin, tenantHandler((req, tx, actor) => markRead(tx, actor, id(req))));
notificationsRouter.delete("/:id", requireTrustedOrigin, tenantHandler((req, tx, actor) => deleteNotification(tx, actor, id(req))));
