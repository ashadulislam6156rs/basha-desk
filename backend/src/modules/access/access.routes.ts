import { Router } from "express";
import { loginRateLimit } from "../../middleware/rate-limit.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import {
  requireTenantPermission,
  requireTrustedOrigin,
  requireTenantSession,
} from "../auth/auth.middleware.js";
import {
  inviteAcceptController,
  inviteCreateController,
  inviteListController,
  inviteRevokeController,
  staffUserCreateController,
  staffUserDeleteController,
  memberAccessController,
  memberStatusController,
  permissionListController,
  roleCreateController,
  roleDeleteController,
  roleListController,
  roleUpdateController,
  userListController,
} from "./access.controller.js";

export const accessRouter = Router();

accessRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});

accessRouter.post(
  "/invites/accept",
  resolveTenantContext,
  loginRateLimit,
  inviteAcceptController,
);

accessRouter.use(resolveTenantContext, requireTenantSession);

accessRouter.get(
  "/permissions",
  requireTenantPermission("role.view"),
  permissionListController,
);
accessRouter.get(
  "/roles",
  requireTenantPermission("role.view"),
  roleListController,
);
accessRouter.post(
  "/roles",
  requireTenantPermission("role.create"),
  requireTrustedOrigin,
  roleCreateController,
);
accessRouter.patch(
  "/roles/:id",
  requireTenantPermission("role.edit"),
  requireTrustedOrigin,
  roleUpdateController,
);
accessRouter.delete(
  "/roles/:id",
  requireTenantPermission("role.delete"),
  requireTrustedOrigin,
  roleDeleteController,
);

accessRouter.get(
  "/users",
  requireTenantPermission("staff_user.view"),
  userListController,
);
accessRouter.post(
  "/users",
  requireTenantPermission("staff_user.create"),
  requireTrustedOrigin,
  staffUserCreateController,
);
accessRouter.delete(
  "/users/:userId",
  requireTenantPermission("staff_user.delete"),
  requireTrustedOrigin,
  staffUserDeleteController,
);
accessRouter.put(
  "/users/:userId/access",
  requireTenantPermission("staff_user.assign"),
  requireTrustedOrigin,
  memberAccessController,
);
accessRouter.patch(
  "/users/:userId/status",
  requireTenantPermission("staff_user.archive"),
  requireTrustedOrigin,
  memberStatusController,
);

accessRouter.get(
  "/invites",
  requireTenantPermission("staff_user.view"),
  inviteListController,
);
accessRouter.post(
  "/invites",
  requireTenantPermission("staff_user.create"),
  requireTrustedOrigin,
  inviteCreateController,
);
accessRouter.delete(
  "/invites/:id",
  requireTenantPermission("staff_user.delete"),
  requireTrustedOrigin,
  inviteRevokeController,
);
