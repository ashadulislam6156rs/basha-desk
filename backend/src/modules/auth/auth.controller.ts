import type { RequestHandler } from "express";
import { AppError } from "../../common/app-error.js";
import {
  clearTenantSessionCookie,
  setTenantSessionCookie,
} from "./auth.middleware.js";
import {
  profileData,
  changeTenantPassword,
  clearTenantAvatar,
  setTenantAvatar,
  signInTenantUser,
  signOutTenantSession,
  TenantAccountLockedError,
  updateTenantProfile,
} from "./auth.service.js";
import { avatarVersion, passwordChangeSchema, sendAvatar } from "../profile/profile.common.js";
import {
  assertBcryptPasswordLength,
  loginSchema,
  profileUpdateSchema,
} from "./auth.validation.js";

export const loginController: RequestHandler = async (request, response) => {
  const input = loginSchema.parse(request.body);
  assertBcryptPasswordLength(input.password);
  const tenant = response.locals.tenantContext;

  try {
    const result = await signInTenantUser(tenant, input, {
      ip: request.ip,
      requestId: String(request.id),
      userAgent: request.get("user-agent"),
    });
    setTenantSessionCookie(
      response,
      result.token,
      result.session.expiresAt.getTime() - Date.now(),
    );
    response.json({
      data: profileData(tenant, result.user, result.membership, {
        expiresAt: result.session.expiresAt,
        absoluteExpiresAt: result.session.absoluteExpiresAt,
      }),
    });
  } catch (error) {
    if (error instanceof TenantAccountLockedError) {
      response.setHeader("Retry-After", String(error.retryAfterSeconds));
    }
    if (error instanceof AppError && error.code === "ERR_INVALID_CREDENTIALS") {
      request.log?.warn(
        { tenantId: tenant.id, requestId: String(request.id) },
        "Tenant staff sign-in failed",
      );
    }
    throw error;
  }
};

export const profileController: RequestHandler = (_request, response) => {
  const tenant = response.locals.tenantContext;
  const auth = response.locals.tenantAuth;
  response.json({
    data: profileData(tenant, auth.user, auth.membership, {
      expiresAt: auth.sessionExpiresAt,
      absoluteExpiresAt: auth.absoluteExpiresAt,
    }),
  });
};

export const updateProfileController: RequestHandler = async (
  request,
  response,
) => {
  const input = profileUpdateSchema.parse(request.body);
  const tenant = response.locals.tenantContext;
  const auth = response.locals.tenantAuth;
  const updatedUser = await updateTenantProfile(tenant.id, auth.user, input, {
    ip: request.ip,
    requestId: String(request.id),
  });
  response.json({
    data: profileData(tenant, updatedUser, auth.membership, {
      expiresAt: auth.sessionExpiresAt,
      absoluteExpiresAt: auth.absoluteExpiresAt,
    }),
  });
};

export const logoutController: RequestHandler = async (request, response) => {
  const tenant = response.locals.tenantContext;
  const auth = response.locals.tenantAuth;
  await signOutTenantSession(tenant.id, auth.sessionId, auth.user.id, {
    ip: request.ip,
    requestId: String(request.id),
  });
  clearTenantSessionCookie(response);
  response.status(204).end();
};

export const changePasswordController: RequestHandler = async (request, response) => {
  const input = passwordChangeSchema.parse(request.body);
  const tenant = response.locals.tenantContext;
  const auth = response.locals.tenantAuth;
  await changeTenantPassword(tenant.id, auth.user, auth.sessionId, input, { ip: request.ip, requestId: String(request.id) });
  response.status(204).end();
};

export const getAvatarController: RequestHandler = async (_request, response) => {
  await sendAvatar(response, response.locals.tenantAuth.user.avatarKey);
};

export const setAvatarController: RequestHandler = async (request, response) => {
  const tenant = response.locals.tenantContext;
  const auth = response.locals.tenantAuth;
  const user = await setTenantAvatar(tenant.id, auth.user, request.body, { ip: request.ip, requestId: String(request.id) });
  response.json({ data: { avatarVersion: avatarVersion(user.avatarKey) } });
};

export const clearAvatarController: RequestHandler = async (request, response) => {
  const tenant = response.locals.tenantContext;
  const auth = response.locals.tenantAuth;
  await clearTenantAvatar(tenant.id, auth.user, { ip: request.ip, requestId: String(request.id) });
  response.status(204).end();
};
