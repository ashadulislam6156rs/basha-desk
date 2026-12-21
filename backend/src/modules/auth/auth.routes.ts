import { Router } from "express";
import { loginRateLimit } from "../../middleware/rate-limit.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import {
  changePasswordController,
  clearAvatarController,
  getAvatarController,
  loginController,
  logoutController,
  profileController,
  setAvatarController,
  updateProfileController,
} from "./auth.controller.js";
import { avatarBody } from "../profile/profile.common.js";
import {
  requireTenantSession,
  requireTrustedOrigin,
} from "./auth.middleware.js";

export const authRouter = Router();

authRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});

authRouter.post("/login", resolveTenantContext, loginRateLimit, loginController);
authRouter.get(
  "/profile",
  resolveTenantContext,
  requireTenantSession,
  profileController,
);
authRouter.patch(
  "/profile",
  resolveTenantContext,
  requireTenantSession,
  requireTrustedOrigin,
  updateProfileController,
);
authRouter.post(
  "/logout",
  resolveTenantContext,
  requireTenantSession,
  requireTrustedOrigin,
  logoutController,
);

authRouter.post(
  "/change-password",
  resolveTenantContext,
  requireTenantSession,
  requireTrustedOrigin,
  loginRateLimit,
  changePasswordController,
);
authRouter.get("/avatar", resolveTenantContext, requireTenantSession, getAvatarController);
authRouter.put("/avatar", resolveTenantContext, requireTenantSession, requireTrustedOrigin, avatarBody, setAvatarController);
authRouter.delete("/avatar", resolveTenantContext, requireTenantSession, requireTrustedOrigin, clearAvatarController);
