import { createHash, randomBytes } from "node:crypto";
import { Router, type RequestHandler } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { paginationMeta, parseListQuery } from "../../common/list-query.js";
import { prisma } from "../../db/prisma.js";
import { loginRateLimit } from "../../middleware/rate-limit.js";
import { platformBillingRouter } from "../platform-billing/platform-billing.routes.js";
import { platformTenantsRouter } from "../platform-tenants/platform-tenants.routes.js";

const router = Router();
const PLATFORM_COOKIE = "platform_sid";
const SESSION_HOURS = 8;
const inviteTokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

router.get("/accept-invite", (_request, response) => {
  response.type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#114f4d"><title>Join Basha Desk</title>
<style>
:root{font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#183330;background:#f3f7f6}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px}main{width:min(100%,520px);background:#fff;border:1px solid #dce8e5;border-radius:18px;padding:32px;box-shadow:0 18px 55px #123b3512}.brand{color:#114f4d;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}h1{margin:14px 0 8px;font-size:28px;letter-spacing:-.03em}p{color:#526663;line-height:1.55}.field{display:grid;gap:7px;margin:16px 0}label{font-size:13px;font-weight:650}input{width:100%;padding:12px;border:1px solid #cbd9d6;border-radius:9px;font:inherit}button{width:100%;padding:12px;border:0;border-radius:9px;background:#114f4d;color:white;font:inherit;font-weight:700;cursor:pointer}button:disabled{opacity:.55;cursor:wait}.notice{padding:12px;border-radius:9px;background:#eef5f3;color:#38514d;font-size:13px;overflow-wrap:anywhere}.error{color:#a52e2e}.hidden{display:none!important}code{overflow-wrap:anywhere}footer{margin-top:22px;color:#71827f;font-size:12px}
</style></head><body><main><div class="brand">Basha Desk</div><h1>Accept platform invitation</h1><p id="intro">Checking your invitation…</p><p id="error" class="error hidden" role="alert"></p>
<form id="accept" class="hidden"><div class="notice" id="invite"></div><div class="field"><label for="name">Full name</label><input id="name" name="name" autocomplete="name" required minlength="2" maxlength="120"></div><div class="field"><label for="password">Create password</label><input id="password" name="password" type="password" autocomplete="new-password" required minlength="12"><small>Use at least 12 characters.</small></div><button id="acceptButton">Create account and continue</button></form>
<section id="done" class="hidden"><div class="notice">Your platform account is ready. You can now sign in.</div></section><footer>Invitation links expire after 72 hours and can be used once.</footer></main><script src="/api/v1/platform/accept-invite.js" defer></script></body></html>`);
});

router.get("/accept-invite.js", (_request, response) => {
  response.type("application/javascript").send(`(() => {
const $ = (id) => document.getElementById(id);
const token = location.hash.slice(1);
history.replaceState(null, "", location.pathname);
let email = "";
function showError(message) { $("error").textContent = message; $("error").classList.remove("hidden"); }
async function post(path, body) {
  const response = await fetch("/api/v1/platform" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || "The request could not be completed.");
  return data;
}
(async () => {
  if (!token) throw new Error("This invitation link is missing its token.");
  const data = await post("/invites/validate", { token });
  email = data.email;
  $("intro").textContent = "You are invited to join the Basha Desk platform team as " + data.role + ".";
  $("invite").textContent = "Invitation for " + email + " · expires " + new Date(data.expiresAt).toLocaleString();
  $("accept").classList.remove("hidden");
})().catch((error) => showError(error.message));

$("accept").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("acceptButton"); button.disabled = true;
  try {
    await post("/invites/accept", { token, name: $("name").value, password: $("password").value });
    $("accept").classList.add("hidden"); $("done").classList.remove("hidden");
    $("intro").textContent = "Welcome to Basha Desk.";
  } catch (error) { showError(error.message); button.disabled = false; }
});
})();`);
});

function setSessionCookie(response: Parameters<RequestHandler>[1], token: string) {
  response.cookie(PLATFORM_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_HOURS * 60 * 60 * 1000,
  });
}

async function audit(
  platformUserId: string,
  action: string,
  entityType: string,
  entityId: string,
  after: Prisma.InputJsonObject,
  request: Parameters<RequestHandler>[0],
  before?: Prisma.InputJsonObject,
) {
  await prisma.platformAuditLog.create({
    data: {
      platformUserId,
      action,
      entityType,
      entityId,
      before,
      after,
      ip: request.ip,
      requestId: String(request.id),
    },
  });
}

async function credentials(email: string, password: string) {
  const user = await prisma.platformUser.findUnique({
    where: { email },
    include: { role: true },
  });
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, "ERR_INVALID_CREDENTIALS", "Unauthorized", "Email or password is incorrect.");
  }
  if (!user.role.isActive) {
    throw new AppError(403, "ERR_PLATFORM_ROLE_INACTIVE", "Forbidden", "This platform role is inactive.");
  }
  return user;
}

async function issueSession(userId: string, request: Parameters<RequestHandler>[0], response: Parameters<RequestHandler>[1]) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);
  await prisma.platformSession.create({
    data: {
      platformUserId: userId,
      tokenHash: inviteTokenHash(token),
      ip: request.ip,
      userAgent: request.get("user-agent")?.slice(0, 500),
      expiresAt,
    },
  });
  setSessionCookie(response, token);
}

const platformAuth: RequestHandler = async (request, response, next) => {
  try {
    const token = request.cookies?.[PLATFORM_COOKIE];
    if (typeof token !== "string" || token.length < 40) {
      throw new AppError(401, "ERR_UNAUTHENTICATED", "Unauthorized", "Platform login is required.");
    }
    const session = await prisma.platformSession.findUnique({
      where: { tokenHash: inviteTokenHash(token) },
      include: {
        platformUser: {
          include: { role: true },
        },
      },
    });
    if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.platformUser.isActive) {
      throw new AppError(401, "ERR_UNAUTHENTICATED", "Unauthorized", "Platform session is invalid or expired.");
    }
    if (!session.platformUser.role.isActive) {
      throw new AppError(403, "ERR_PLATFORM_ROLE_INACTIVE", "Forbidden", "This platform role is inactive.");
    }
    response.locals.platformUser = session.platformUser;
    response.locals.platformSessionId = session.id;
    next();
  } catch (error) {
    next(error);
  }
};

const requireSuperAdmin: RequestHandler = (_request, response, next) => {
  const user = response.locals.platformUser;
  if (!user?.role?.isSuperAdmin) {
    next(new AppError(403, "ERR_FORBIDDEN", "Forbidden", "Only a Platform Super Admin can manage platform invitations."));
    return;
  }
  next();
};

router.post("/auth/login", loginRateLimit, async (request, response) => {
  const input = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(200) }).parse(request.body);
  const user = await credentials(input.email, input.password);
  await prisma.platformUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await issueSession(user.id, request, response);
  await audit(user.id, "platform.auth.login", "platform_user", user.id, {}, request);
  response.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role.code } });
});

router.post("/auth/logout", platformAuth, async (_request, response) => {
  await prisma.platformSession.update({ where: { id: response.locals.platformSessionId }, data: { revokedAt: new Date() } });
  response.clearCookie(PLATFORM_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/" });
  response.status(204).end();
});

router.get("/auth/me", platformAuth, (_request, response) => {
  const user = response.locals.platformUser;
  response.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role.code, isSuperAdmin: user.role.isSuperAdmin } });
});

// Keep invite tokens in POST bodies so access logs never record them in URLs.
router.post("/invites/validate", loginRateLimit, async (request, response) => {
  const { token } = z.object({ token: z.string().min(40).max(200) }).parse(request.body);
  const invite = await prisma.platformInvite.findUnique({ where: { tokenHash: inviteTokenHash(token) }, include: { role: true } });
  if (!invite || invite.status !== "PENDING" || invite.expiresAt <= new Date() || !invite.role.isActive) {
    throw new AppError(404, "ERR_INVITE_INVALID", "Not Found", "This platform invitation is invalid or expired.");
  }
  response.json({ email: invite.email, role: invite.role.nameEn, expiresAt: invite.expiresAt });
});

// Public, one-time acceptance. A platform account with this email must use the
// authenticated role-assignment endpoint instead of creating a duplicate.
router.post("/invites/accept", loginRateLimit, async (request, response) => {
  const input = z.object({ token: z.string().min(40).max(200), name: z.string().trim().min(2).max(120), password: z.string().min(12).max(200) }).parse(request.body);
  if (bcrypt.truncates(input.password)) {
    throw new AppError(422, "ERR_PASSWORD_TOO_LONG", "Validation Error", "Password must be at most 72 UTF-8 bytes.");
  }
  const invite = await prisma.platformInvite.findUnique({ where: { tokenHash: inviteTokenHash(input.token) }, include: { role: true } });
  if (!invite || invite.status !== "PENDING" || invite.expiresAt <= new Date() || !invite.role.isActive) {
    throw new AppError(404, "ERR_INVITE_INVALID", "Not Found", "This platform invitation is invalid or expired.");
  }
  if (await prisma.platformUser.findUnique({ where: { email: invite.email }, select: { id: true } })) {
    throw new AppError(409, "ERR_PLATFORM_USER_EXISTS", "Conflict", "An account already exists. Sign in and ask a Super Admin to assign the role.");
  }
  const passwordHash = await bcrypt.hash(input.password, 12);
  const result = await prisma.$transaction(async (tx) => {
    const accepted = await tx.platformInvite.updateMany({
      where: { id: invite.id, status: "PENDING", expiresAt: { gt: new Date() } },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    if (accepted.count !== 1) throw new AppError(409, "ERR_INVITE_ALREADY_USED", "Conflict", "This platform invitation has already been used.");
    const created = await tx.platformUser.create({
      data: { email: invite.email, name: input.name, passwordHash, roleId: invite.roleId },
      select: { id: true, email: true, name: true },
    });
    await tx.platformAuditLog.create({
      data: { platformUserId: created.id, action: "platform.invite.accept", entityType: "platform_invite", entityId: invite.id, after: { email: invite.email, roleId: invite.roleId } },
    });
    return created;
  });
  response.status(201).json({ user: result });
});

router.use(platformAuth, requireSuperAdmin);

// Tenant registry/provisioning ও platform billing (প্রবাহ ১)
router.use("/tenants", platformTenantsRouter);
router.use("/billing", platformBillingRouter);

router.get("/audit-logs", async (request, response) => {
  const query = parseListQuery(request.query, ["createdAt", "action", "entityType"], "createdAt");
  const filters = z.object({
    action: z.string().trim().max(120).optional(),
    entityType: z.string().trim().max(120).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  }).parse(request.query);
  if (filters.from && filters.to && filters.from > filters.to) {
    throw new AppError(422, "ERR_INVALID_DATE_RANGE", "Validation Error", "The start date must be before the end date.");
  }
  const where: Prisma.PlatformAuditLogWhereInput = {
    ...(filters.action ? { action: { contains: filters.action, mode: "insensitive" } } : {}),
    ...(filters.entityType ? { entityType: { contains: filters.entityType, mode: "insensitive" } } : {}),
    ...(filters.from || filters.to ? { createdAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lt: new Date(filters.to.getTime() + 24 * 60 * 60 * 1000) } : {}) } } : {}),
    ...(query.search ? { OR: [
      { action: { contains: query.search, mode: "insensitive" } },
      { entityType: { contains: query.search, mode: "insensitive" } },
      { entityId: { contains: query.search, mode: "insensitive" } },
      { tenantId: { contains: query.search, mode: "insensitive" } },
      { requestId: { contains: query.search, mode: "insensitive" } },
      { ip: { contains: query.search, mode: "insensitive" } },
      { platformUser: { is: { name: { contains: query.search, mode: "insensitive" } } } },
      { platformUser: { is: { email: { contains: query.search, mode: "insensitive" } } } },
    ] } : {}),
  };
  const orderBy = [{ [query.sort]: query.order }, { id: "desc" }] as Prisma.PlatformAuditLogOrderByWithRelationInput[];
  const [logs, total] = await prisma.$transaction([
    prisma.platformAuditLog.findMany({
      where,
      include: { platformUser: { select: { id: true, name: true, email: true } } },
      orderBy,
      skip: query.skip,
      take: query.take,
    }),
    prisma.platformAuditLog.count({ where }),
  ]);
  response.json({ data: logs, meta: paginationMeta(query.page, query.pageSize, total) });
});

router.get("/invites", async (request, response) => {
  const query = parseListQuery(request.query, ["createdAt", "expiresAt", "email"], "createdAt");
  const where: Prisma.PlatformInviteWhereInput = {
    status: "PENDING",
    expiresAt: { gt: new Date() },
    ...(query.search ? { email: { contains: query.search, mode: "insensitive" } } : {}),
  };
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.PlatformInviteOrderByWithRelationInput[];
  const [invites, total] = await prisma.$transaction([
    prisma.platformInvite.findMany({
      where,
      include: { role: { select: { id: true, code: true, nameBn: true, nameEn: true } } },
      orderBy,
      skip: query.skip,
      take: query.take,
    }),
    prisma.platformInvite.count({ where }),
  ]);
  response.json({ data: invites, meta: paginationMeta(query.page, query.pageSize, total) });
});

router.get("/roles", async (request, response) => {
  const query = parseListQuery(request.query, ["code", "nameBn", "nameEn", "createdAt"], "code", "asc");
  const where: Prisma.PlatformRoleWhereInput = {
    isActive: true,
    ...(query.search ? { OR: [{ code: { contains: query.search, mode: "insensitive" } }, { nameBn: { contains: query.search } }, { nameEn: { contains: query.search, mode: "insensitive" } }] } : {}),
  };
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.PlatformRoleOrderByWithRelationInput[];
  const [roles, total] = await prisma.$transaction([
    prisma.platformRole.findMany({
      where,
      select: { id: true, code: true, nameBn: true, nameEn: true, description: true, isSuperAdmin: true, isSystem: true, isActive: true, _count: { select: { platformUsersByRole: true, platformRolePermissionsByRole: true } } },
      orderBy,
      skip: query.skip,
      take: query.take,
    }),
    prisma.platformRole.count({ where }),
  ]);
  response.json({ data: roles, meta: paginationMeta(query.page, query.pageSize, total) });
});

router.get("/permissions", async (_request, response) => {
  const permissions = await prisma.platformPermission.findMany({
    orderBy: [{ module: "asc" }, { sortOrder: "asc" }, { code: "asc" }],
    select: { code: true, module: true, action: true, descriptionBn: true, descriptionEn: true },
  });
  response.json({ data: permissions });
});

router.get("/roles/:id", async (request, response) => {
  const id = z.string().uuid().parse(request.params.id);
  const role = await prisma.platformRole.findUnique({
    where: { id },
    include: { platformRolePermissionsByRole: { select: { permissionCode: true } } },
  });
  if (!role) throw new AppError(404, "ERR_PLATFORM_ROLE_NOT_FOUND", "Not Found", "Platform role not found.");
  response.json({ role: { ...role, permissionCodes: role.platformRolePermissionsByRole.map((item) => item.permissionCode) } });
});

const platformRoleInput = z.object({
  code: z.string().trim().min(2).max(60).regex(/^[a-z][a-z0-9_]*$/),
  nameBn: z.string().trim().min(2).max(100),
  nameEn: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).nullable().optional(),
  permissionCodes: z.array(z.string().min(3).max(120)).max(200),
});

router.post("/roles", async (request, response) => {
  const input = platformRoleInput.parse(request.body);
  const permissionCodes = [...new Set(input.permissionCodes)];
  const permissionCount = await prisma.platformPermission.count({ where: { code: { in: permissionCodes } } });
  if (permissionCount !== permissionCodes.length) throw new AppError(422, "ERR_INVALID_PLATFORM_PERMISSION", "Validation Error", "One or more platform permissions are invalid.");
  const role = await prisma.$transaction(async (tx) => {
    const created = await tx.platformRole.create({
      data: { code: input.code.toUpperCase(), nameBn: input.nameBn, nameEn: input.nameEn, description: input.description ?? null, isSystem: false, isSuperAdmin: false },
    });
    if (permissionCodes.length) await tx.platformRolePermission.createMany({ data: permissionCodes.map((permissionCode) => ({ roleId: created.id, permissionCode })) });
    await tx.platformAuditLog.create({ data: { platformUserId: response.locals.platformUser.id, action: "platform.role.create", entityType: "platform_role", entityId: created.id, after: { code: created.code, permissionCodes }, ip: request.ip, requestId: String(request.id) } });
    return created;
  });
  response.status(201).json({ role });
});

router.patch("/roles/:id", async (request, response) => {
  const id = z.string().uuid().parse(request.params.id);
  const input = platformRoleInput.omit({ code: true }).parse(request.body);
  const permissionCodes = [...new Set(input.permissionCodes)];
  const [target, permissionCount] = await Promise.all([
    prisma.platformRole.findUnique({ where: { id } }),
    prisma.platformPermission.count({ where: { code: { in: permissionCodes } } }),
  ]);
  if (!target) throw new AppError(404, "ERR_PLATFORM_ROLE_NOT_FOUND", "Not Found", "Platform role not found.");
  if (target.isSystem || target.isSuperAdmin) throw new AppError(409, "ERR_PLATFORM_ROLE_PROTECTED", "Conflict", "System and Super Admin roles cannot be edited.");
  if (permissionCount !== permissionCodes.length) throw new AppError(422, "ERR_INVALID_PLATFORM_PERMISSION", "Validation Error", "One or more platform permissions are invalid.");
  const role = await prisma.$transaction(async (tx) => {
    const updated = await tx.platformRole.update({ where: { id }, data: { nameBn: input.nameBn, nameEn: input.nameEn, description: input.description ?? null } });
    await tx.platformRolePermission.deleteMany({ where: { roleId: id } });
    if (permissionCodes.length) await tx.platformRolePermission.createMany({ data: permissionCodes.map((permissionCode) => ({ roleId: id, permissionCode })) });
    await tx.platformAuditLog.create({ data: { platformUserId: response.locals.platformUser.id, action: "platform.role.update", entityType: "platform_role", entityId: id, before: { nameBn: target.nameBn, nameEn: target.nameEn, description: target.description }, after: { nameBn: updated.nameBn, nameEn: updated.nameEn, description: updated.description, permissionCodes }, ip: request.ip, requestId: String(request.id) } });
    return updated;
  });
  response.json({ role });
});

router.delete("/roles/:id", async (request, response) => {
  const id = z.string().uuid().parse(request.params.id);
  const role = await prisma.platformRole.findUnique({ where: { id } });
  if (!role) throw new AppError(404, "ERR_PLATFORM_ROLE_NOT_FOUND", "Not Found", "Platform role not found.");
  if (role.isSystem || role.isSuperAdmin) throw new AppError(409, "ERR_PLATFORM_ROLE_PROTECTED", "Conflict", "System and Super Admin roles cannot be deactivated.");
  const [users, pendingInvites] = await Promise.all([
    prisma.platformUser.count({ where: { roleId: id } }),
    prisma.platformInvite.count({ where: { roleId: id, status: "PENDING", expiresAt: { gt: new Date() } } }),
  ]);
  if (users || pendingInvites) throw new AppError(409, "ERR_PLATFORM_ROLE_IN_USE", "Conflict", "Reassign users and revoke pending invitations before deactivating this role.");
  await prisma.$transaction([
    prisma.platformRole.update({ where: { id }, data: { isActive: false } }),
    prisma.platformAuditLog.create({ data: { platformUserId: response.locals.platformUser.id, action: "platform.role.deactivate", entityType: "platform_role", entityId: id, before: { isActive: true }, after: { isActive: false }, ip: request.ip, requestId: String(request.id) } }),
  ]);
  response.status(204).end();
});

router.get("/users", async (request, response) => {
  const query = parseListQuery(request.query, ["email", "name", "createdAt", "lastLoginAt"], "email", "asc");
  const where: Prisma.PlatformUserWhereInput = query.search
    ? { OR: [{ email: { contains: query.search, mode: "insensitive" } }, { name: { contains: query.search, mode: "insensitive" } }] }
    : {};
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.PlatformUserOrderByWithRelationInput[];
  const [users, total] = await prisma.$transaction([
    prisma.platformUser.findMany({
      where,
      select: { id: true, email: true, name: true, isActive: true, lastLoginAt: true, role: { select: { id: true, code: true, nameBn: true, nameEn: true, isSuperAdmin: true } } },
      orderBy,
      skip: query.skip,
      take: query.take,
    }),
    prisma.platformUser.count({ where }),
  ]);
  response.json({ data: users, meta: paginationMeta(query.page, query.pageSize, total) });
});

router.post("/invites", async (request, response) => {
  const input = z.object({ email: z.string().email().max(254), roleId: z.string().uuid() }).parse(request.body);
  const email = input.email.toLowerCase();
  const existingUser = await prisma.platformUser.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) throw new AppError(409, "ERR_PLATFORM_USER_EXISTS", "Conflict", "Assign an existing user's role with PATCH /users/:id/role.");
  const role = await prisma.platformRole.findUnique({ where: { id: input.roleId } });
  if (!role?.isActive) throw new AppError(404, "ERR_PLATFORM_ROLE_NOT_FOUND", "Not Found", "The selected platform role is unavailable.");

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
  const invite = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
    await tx.platformInvite.updateMany({ where: { email, status: "PENDING" }, data: { status: "REVOKED", revokedAt: new Date() } });
    const created = await tx.platformInvite.create({
      data: { email, roleId: role.id, invitedByPlatformUserId: response.locals.platformUser.id, tokenHash: inviteTokenHash(token), expiresAt },
    });
    await tx.platformAuditLog.create({
      data: { platformUserId: response.locals.platformUser.id, action: "platform.invite.create", entityType: "platform_invite", entityId: created.id, after: { email, roleId: role.id, expiresAt: expiresAt.toISOString() }, ip: request.ip, requestId: String(request.id) },
    });
    return created;
  });
  const origin = process.env.PLATFORM_INVITE_ORIGIN ?? "http://localhost:4000";
  response.status(201).json({
    id: invite.id,
    email: invite.email,
    role: { id: role.id, code: role.code, nameBn: role.nameBn, nameEn: role.nameEn },
    expiresAt: invite.expiresAt,
    acceptUrl: `${origin.replace(/\/$/, "")}/api/v1/platform/accept-invite#${token}`,
    acceptEndpoint: "/api/v1/platform/invites/accept",
    delivery: "manual",
  });
});

router.delete("/invites/:id", async (request, response) => {
  const id = z.string().uuid().parse(request.params.id);
  const invite = await prisma.platformInvite.findUnique({ where: { id } });
  if (!invite || invite.status !== "PENDING") throw new AppError(404, "ERR_INVITE_NOT_FOUND", "Not Found", "Pending invitation not found.");
  await prisma.platformInvite.update({ where: { id }, data: { status: "REVOKED", revokedAt: new Date() } });
  await audit(response.locals.platformUser.id, "platform.invite.revoke", "platform_invite", id, { email: invite.email }, request);
  response.status(204).end();
});

router.patch("/users/:id/role", async (request, response) => {
  const id = z.string().uuid().parse(request.params.id);
  const input = z.object({ roleId: z.string().uuid() }).parse(request.body);
  const [target, nextRole] = await Promise.all([
    prisma.platformUser.findUnique({ where: { id }, include: { role: true } }),
    prisma.platformRole.findUnique({ where: { id: input.roleId } }),
  ]);
  if (!target) throw new AppError(404, "ERR_PLATFORM_USER_NOT_FOUND", "Not Found", "Platform user not found.");
  if (!nextRole?.isActive) throw new AppError(404, "ERR_PLATFORM_ROLE_NOT_FOUND", "Not Found", "The selected platform role is unavailable.");
  if (target.roleId !== nextRole.id && target.role.isSuperAdmin && !nextRole.isSuperAdmin) {
    const activeSuperAdmins = await prisma.platformUser.count({ where: { isActive: true, role: { isSuperAdmin: true } } });
    if (activeSuperAdmins <= 1) throw new AppError(409, "ERR_LAST_SUPER_ADMIN", "Conflict", "The last active Platform Super Admin cannot be demoted.");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.platformUser.update({ where: { id }, data: { roleId: nextRole.id }, select: { id: true, email: true, name: true, roleId: true } });
    await tx.platformSession.updateMany({ where: { platformUserId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.platformAuditLog.create({
      data: { platformUserId: response.locals.platformUser.id, action: "platform.user.role_change", entityType: "platform_user", entityId: id, before: { roleId: target.roleId }, after: { roleId: nextRole.id }, ip: request.ip, requestId: String(request.id) },
    });
    return user;
  });
  response.json({ user: updated, role: { id: nextRole.id, code: nextRole.code, nameBn: nextRole.nameBn, nameEn: nextRole.nameEn } });
});

router.patch("/users/:id/status", async (request, response) => {
  const id = z.string().uuid().parse(request.params.id);
  const { isActive } = z.object({ isActive: z.boolean() }).parse(request.body);
  const target = await prisma.platformUser.findUnique({ where: { id }, include: { role: true } });
  if (!target) throw new AppError(404, "ERR_PLATFORM_USER_NOT_FOUND", "Not Found", "Platform user not found.");
  if (target.isActive === isActive) return response.json({ user: { id: target.id, isActive } });
  if (!isActive && target.role.isSuperAdmin) {
    const activeSuperAdmins = await prisma.platformUser.count({ where: { isActive: true, role: { isSuperAdmin: true } } });
    if (activeSuperAdmins <= 1) throw new AppError(409, "ERR_LAST_SUPER_ADMIN", "Conflict", "The last active Platform Super Admin cannot be deactivated.");
  }
  const user = await prisma.$transaction(async (tx) => {
    const updated = await tx.platformUser.update({ where: { id }, data: { isActive }, select: { id: true, isActive: true } });
    if (!isActive) await tx.platformSession.updateMany({ where: { platformUserId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.platformAuditLog.create({ data: { platformUserId: response.locals.platformUser.id, action: isActive ? "platform.user.activate" : "platform.user.deactivate", entityType: "platform_user", entityId: id, before: { isActive: target.isActive }, after: { isActive }, ip: request.ip, requestId: String(request.id) } });
    return updated;
  });
  response.json({ user });
});

export const platformRouter = router;
