import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { paginationMeta, parseListQuery } from "../../common/list-query.js";
import { prisma } from "../../db/prisma.js";

export const platformSupportRouter = Router();
const ScopeSchema = z.enum(["metadata", "properties", "finance"]);
const actorOf = (response: Response) => response.locals.platformUser.id as string;
const grantId = (request: Request) => z.string().uuid().parse(request.params.id);

platformSupportRouter.get("/agents", async (_request, response) => {
  const users = await prisma.platformUser.findMany({
    where: {
      isActive: true, deletedAt: null, emailVerifiedAt: { not: null }, role: { isActive: true, isSuperAdmin: false,
        platformRolePermissionsByRole: { some: { permissionCode: "support_access.view" } },
      },
    },
    select: { id: true, name: true, email: true, role: { select: { nameEn: true, code: true } } },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    take: 200,
  });
  response.json({ data: users });
});

platformSupportRouter.get("/grants", async (request, response) => {
  const query = parseListQuery(request.query, ["createdAt", "expiresAt"], "createdAt");
  const filters = z.object({
    status: z.enum(["active", "expired", "revoked"]).default("active"),
    tenantId: z.string().uuid().optional(),
  }).parse(request.query);
  const now = new Date();
  const where = {
    ...(filters.tenantId ? { tenantId: filters.tenantId } : {}),
    ...(filters.status === "active" ? { revokedAt: null, expiresAt: { gt: now } } : {}),
    ...(filters.status === "expired" ? { revokedAt: null, expiresAt: { lte: now } } : {}),
    ...(filters.status === "revoked" ? { revokedAt: { not: null } } : {}),
    ...(query.search ? { OR: [
      { tenant: { name: { contains: query.search, mode: "insensitive" as const } } },
      { tenant: { slug: { contains: query.search, mode: "insensitive" as const } } },
      { agent: { name: { contains: query.search, mode: "insensitive" as const } } },
      { agent: { email: { contains: query.search, mode: "insensitive" as const } } },
    ] } : {}),
  };
  const [data, total] = await prisma.$transaction([
    prisma.supportAccessGrant.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take,
      include: {
        tenant: { select: { id: true, name: true, slug: true, status: true } },
        agent: { select: { id: true, name: true, email: true } },
        grantedBy: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.supportAccessGrant.count({ where }),
  ]);
  response.json({ data, meta: paginationMeta(query.page, query.pageSize, total) });
});

platformSupportRouter.post("/grants", async (request, response) => {
  const input = z.object({
    tenantId: z.string().uuid(),
    platformUserId: z.string().uuid(),
    scope: z.array(ScopeSchema).min(1).max(3).refine((items) => new Set(items).size === items.length, "Duplicate scopes are not allowed"),
    reason: z.string().trim().min(10).max(500),
    expiresAt: z.coerce.date(),
  }).parse(request.body);
  const now = new Date();
  const maxExpiry = now.getTime() + 24 * 60 * 60 * 1000;
  if (input.expiresAt <= now || input.expiresAt.getTime() > maxExpiry) {
    throw new AppError(422, "ERR_INVALID_GRANT_EXPIRY", "Validation Error", "Support access must expire within the next 24 hours.");
  }
  const [tenant, agent] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: input.tenantId }, select: { id: true, name: true, slug: true } }),
    prisma.platformUser.findUnique({ where: { id: input.platformUserId }, include: { role: { include: { platformRolePermissionsByRole: true } } } }),
  ]);
  if (!tenant) throw new AppError(404, "ERR_TENANT_NOT_FOUND", "Not Found", "Workspace not found.");
  if (!agent || !agent.isActive || agent.deletedAt || !agent.emailVerifiedAt || !agent.role.isActive || agent.role.isSuperAdmin || !agent.role.platformRolePermissionsByRole.some((permission) => permission.permissionCode === "support_access.view")) {
    throw new AppError(422, "ERR_INVALID_SUPPORT_AGENT", "Validation Error", "Select an active verified platform user with the Support Access permission.");
  }
  const grant = await prisma.$transaction(async (tx) => {
    const created = await tx.supportAccessGrant.create({ data: {
      tenantId: tenant.id, platformUserId: agent.id, grantedById: actorOf(response), scope: input.scope,
      reason: input.reason, expiresAt: input.expiresAt,
    }, include: {
      tenant: { select: { id: true, name: true, slug: true, status: true } },
      agent: { select: { id: true, name: true, email: true } },
      grantedBy: { select: { id: true, name: true, email: true } },
    } });
    await tx.platformAuditLog.create({ data: {
      platformUserId: actorOf(response), tenantId: tenant.id, action: "platform.support_access.grant",
      entityType: "support_access_grant", entityId: created.id,
      after: { agentId: agent.id, scope: input.scope, reason: input.reason, expiresAt: input.expiresAt.toISOString() },
      ip: request.ip, requestId: String(request.id),
    } });
    return created;
  });
  response.status(201).json({ grant });
});

platformSupportRouter.post("/grants/:id/revoke", async (request, response) => {
  const id = grantId(request);
  const grant = await prisma.supportAccessGrant.findUnique({ where: { id }, include: { tenant: { select: { id: true, name: true } }, agent: { select: { id: true, name: true, email: true } } } });
  if (!grant) throw new AppError(404, "ERR_SUPPORT_GRANT_NOT_FOUND", "Not Found", "Support access grant not found.");
  if (grant.revokedAt) throw new AppError(409, "ERR_SUPPORT_GRANT_REVOKED", "Conflict", "This support access grant has already been revoked.");
  const revokedAt = new Date();
  await prisma.$transaction(async (tx) => {
    const changed = await tx.supportAccessGrant.updateMany({ where: { id, revokedAt: null }, data: { revokedAt } });
    if (!changed.count) throw new AppError(409, "ERR_SUPPORT_GRANT_REVOKED", "Conflict", "This support access grant has already been revoked.");
    await tx.platformAuditLog.create({ data: {
      platformUserId: actorOf(response), tenantId: grant.tenantId, action: "platform.support_access.revoke",
      entityType: "support_access_grant", entityId: id,
      before: { revokedAt: null, expiresAt: grant.expiresAt.toISOString() }, after: { revokedAt: revokedAt.toISOString(), agentId: grant.platformUserId, scope: grant.scope },
      ip: request.ip, requestId: String(request.id),
    } });
  });
  response.json({ id, revokedAt });
});
