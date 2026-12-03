import type { RequestHandler } from "express";
import { parseListQuery } from "../../common/list-query.js";
import { env } from "../../config/env.js";
import {
  acceptStaffInvite,
  assignMemberAccess,
  createCustomRole,
  createStaffUser,
  createStaffInvite,
  deleteCustomRole,
  deleteStaffUser,
  listInvites,
  listPermissions,
  listRoles,
  listUsers,
  revokeStaffInvite,
  setMemberStatus,
  updateCustomRole,
  type AccessActor,
} from "./access.service.js";
import {
  assertPasswordByteLength,
  inviteAcceptSchema,
  inviteCreateSchema,
  memberAccessSchema,
  memberStatusSchema,
  parseUuid,
  roleCreateSchema,
  roleUpdateSchema,
  staffUserCreateSchema,
} from "./access.validation.js";

function currentActor(response: Parameters<RequestHandler>[1]): AccessActor {
  const auth = response.locals.tenantAuth;
  return {
    userId: auth.user.id,
    roleCode: auth.membership.role.code,
    permissionCodes: auth.membership.role.rolePermissionsByRole.map(
      (entry: { permission: { code: string } }) => entry.permission.code,
    ),
  };
}

function requestMetadata(request: Parameters<RequestHandler>[0]) {
  return { ip: request.ip, requestId: String(request.id) };
}

export const permissionListController: RequestHandler = async (
  request,
  response,
) => {
  const query = parseListQuery(
    request.query,
    ["module", "action", "sortOrder", "code"],
    "sortOrder",
    "asc",
  );
  const result = await listPermissions(response.locals.tenantContext.id, query);
  response.json(result);
};

export const roleListController: RequestHandler = async (request, response) => {
  const query = parseListQuery(
    request.query,
    ["code", "nameBn", "nameEn", "createdAt"],
    "code",
    "asc",
  );
  const result = await listRoles(response.locals.tenantContext.id, query);
  response.json(result);
};

export const roleCreateController: RequestHandler = async (
  request,
  response,
) => {
  const role = await createCustomRole(
    response.locals.tenantContext.id,
    currentActor(response),
    roleCreateSchema.parse(request.body),
    requestMetadata(request),
  );
  response.status(201).json({ data: role });
};

export const roleUpdateController: RequestHandler = async (
  request,
  response,
) => {
  const role = await updateCustomRole(
    response.locals.tenantContext.id,
    parseUuid(request.params.id, "role ID"),
    currentActor(response),
    roleUpdateSchema.parse(request.body),
    requestMetadata(request),
  );
  response.json({ data: role });
};

export const roleDeleteController: RequestHandler = async (
  request,
  response,
) => {
  await deleteCustomRole(
    response.locals.tenantContext.id,
    parseUuid(request.params.id, "role ID"),
    currentActor(response),
    requestMetadata(request),
  );
  response.status(204).end();
};

export const userListController: RequestHandler = async (request, response) => {
  const query = parseListQuery(
    request.query,
    ["name", "email", "createdAt"],
    "createdAt",
  );
  const result = await listUsers(response.locals.tenantContext.id, query);
  response.json(result);
};

export const staffUserCreateController: RequestHandler = async (request, response) => {
  const input = staffUserCreateSchema.parse(request.body);
  assertPasswordByteLength(input.password);
  const user = await createStaffUser(
    response.locals.tenantContext.id,
    currentActor(response),
    input,
    requestMetadata(request),
  );
  response.status(201).json({ data: user });
};

export const staffUserDeleteController: RequestHandler = async (request, response) => {
  await deleteStaffUser(
    response.locals.tenantContext.id,
    parseUuid(request.params.userId, "user ID"),
    currentActor(response),
    requestMetadata(request),
  );
  response.status(204).end();
};

export const memberAccessController: RequestHandler = async (
  request,
  response,
) => {
  const membership = await assignMemberAccess(
    response.locals.tenantContext.id,
    parseUuid(request.params.userId, "user ID"),
    currentActor(response),
    memberAccessSchema.parse(request.body),
    requestMetadata(request),
  );
  response.json({ data: membership });
};

export const memberStatusController: RequestHandler = async (
  request,
  response,
) => {
  const membership = await setMemberStatus(
    response.locals.tenantContext.id,
    parseUuid(request.params.userId, "user ID"),
    currentActor(response),
    memberStatusSchema.parse(request.body).isActive,
    requestMetadata(request),
  );
  response.json({ data: membership });
};

export const inviteListController: RequestHandler = async (
  request,
  response,
) => {
  const query = parseListQuery(
    request.query,
    ["createdAt", "expiresAt", "email"],
    "createdAt",
  );
  const result = await listInvites(response.locals.tenantContext.id, query);
  response.json(result);
};

export const inviteCreateController: RequestHandler = async (
  request,
  response,
) => {
  const tenant = response.locals.tenantContext;
  const { invite, token } = await createStaffInvite(
    tenant.id,
    currentActor(response),
    inviteCreateSchema.parse(request.body),
    requestMetadata(request),
  );
  const origin = env.NODE_ENV === "development"
    ? env.CORS_ORIGIN.split(",")[0].trim().replace(/\/$/, "")
    : `${request.protocol}://${tenant.resolvedHost}`;
  const query = new URLSearchParams();
  if (env.NODE_ENV === "development") query.set("workspace", tenant.slug);
  const queryString = query.toString();
  response.status(201).json({
    data: {
      ...invite,
      acceptUrl: `${origin}/accept-invite${queryString ? `?${queryString}` : ""}#${token}`,
      acceptEndpoint: "/api/v1/access/invites/accept",
      delivery: "manual",
    },
  });
};

export const inviteRevokeController: RequestHandler = async (
  request,
  response,
) => {
  await revokeStaffInvite(
    response.locals.tenantContext.id,
    parseUuid(request.params.id, "invite ID"),
    currentActor(response),
    requestMetadata(request),
  );
  response.status(204).end();
};

export const inviteAcceptController: RequestHandler = async (
  request,
  response,
) => {
  const input = inviteAcceptSchema.parse(request.body);
  assertPasswordByteLength(input.password);
  const result = await acceptStaffInvite(
    response.locals.tenantContext,
    input,
    requestMetadata(request),
  );
  response.status(201).json({
    data: result,
    next: "/api/v1/auth/login",
  });
};
