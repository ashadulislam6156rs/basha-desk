import { createHash, randomBytes } from "node:crypto";
import { Prisma, type User } from "@prisma/client";
import bcrypt from "bcryptjs";
import { AppError } from "../../common/app-error.js";
import { type ListQuery, paginationMeta } from "../../common/list-query.js";
import { prisma } from "../../db/prisma.js";
import { withTenantTransaction } from "../../db/tenant-transaction.js";
import type { TenantContext } from "../../middleware/tenant-context.js";
import { assertWithinLimit, countTenantUsage } from "../platform-billing/entitlement.service.js";
import type {
  InviteAcceptInput,
  InviteCreateInput,
  MemberAccessInput,
  RoleCreateInput,
  RoleUpdateInput,
  StaffUserCreateInput,
} from "./access.validation.js";

const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

const inviteTokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export type AccessActor = {
  userId: string;
  roleCode: string;
  permissionCodes: readonly string[];
};

export type AuditMetadata = {
  ip?: string;
  requestId: string;
};

type Tx = Prisma.TransactionClient;

function isOwnerRole(role: {
  code: string;
  isSystem: boolean;
  tenantId: string | null;
}) {
  return role.isSystem && role.tenantId === null && role.code === "OWNER";
}

function normalizePhone(phone: string) {
  return phone.replace(/[\s()-]/g, "");
}

function normalizeContact(input: Pick<InviteCreateInput, "email" | "phone">) {
  return {
    email: input.email?.trim().toLowerCase(),
    phone: input.phone ? normalizePhone(input.phone) : undefined,
  };
}

function assertScopeInput(
  input: Pick<MemberAccessInput, "scopeAll" | "propertyIds">,
) {
  if (input.scopeAll && input.propertyIds.length > 0) {
    throw new AppError(
      422,
      "ERR_SCOPE_CONFLICT",
      "Validation Error",
      "Property IDs cannot be supplied when access covers all properties.",
    );
  }
}

async function assertPropertiesBelongToTenant(
  tx: Tx,
  tenantId: string,
  propertyIds: readonly string[],
) {
  const uniqueIds = [...new Set(propertyIds)];
  if (uniqueIds.length === 0) return uniqueIds;

  const count = await tx.property.count({
    where: { tenantId, id: { in: uniqueIds }, deletedAt: null },
  });
  if (count !== uniqueIds.length) {
    throw new AppError(
      422,
      "ERR_PROPERTY_SCOPE_INVALID",
      "Validation Error",
      "One or more selected properties are unavailable in this workspace.",
    );
  }
  return uniqueIds;
}

async function getAssignableRole(tx: Tx, tenantId: string, roleId: string) {
  const role = await tx.role.findFirst({
    where: {
      id: roleId,
      OR: [{ tenantId: null, isSystem: true }, { tenantId }],
    },
    include: { rolePermissionsByRole: { select: { permissionCode: true } } },
  });
  if (!role) {
    throw new AppError(
      404,
      "ERR_ROLE_NOT_FOUND",
      "Not Found",
      "The selected role is unavailable in this workspace.",
    );
  }
  if (role.isSystem && role.code === "RENTER") {
    throw new AppError(
      422,
      "ERR_ROLE_NOT_ASSIGNABLE",
      "Validation Error",
      "The renter portal role cannot be assigned to a staff user.",
    );
  }
  return role;
}

function assertGrantAuthority(
  actor: AccessActor,
  permissionCodes: readonly string[],
) {
  const actorPermissions = new Set(actor.permissionCodes);
  const forbidden = permissionCodes.find((code) => !actorPermissions.has(code));
  if (forbidden) {
    throw new AppError(
      403,
      "ERR_GRANT_AUTHORITY",
      "Forbidden",
      "You cannot grant a permission that you do not have.",
    );
  }
}

function assertCanAssignRole(
  actor: AccessActor,
  role: { rolePermissionsByRole: { permissionCode: string }[] },
) {
  assertGrantAuthority(
    actor,
    role.rolePermissionsByRole.map((entry) => entry.permissionCode),
  );
}

async function assertPermissionCodes(
  tx: Tx,
  permissionCodes: readonly string[],
) {
  const uniqueCodes = [...new Set(permissionCodes)];
  const count = await tx.permission.count({
    where: { code: { in: uniqueCodes } },
  });
  if (count !== uniqueCodes.length) {
    throw new AppError(
      422,
      "ERR_PERMISSION_INVALID",
      "Validation Error",
      "One or more permission codes are invalid.",
    );
  }
  return uniqueCodes;
}

async function audit(
  tx: Tx,
  tenantId: string,
  actorUserId: string,
  action: string,
  entityType: string,
  entityId: string,
  metadata: AuditMetadata,
  changes: { before?: Prisma.InputJsonObject; after?: Prisma.InputJsonObject },
) {
  await tx.auditLog.create({
    data: {
      tenantId,
      userId: actorUserId,
      actorKind: "USER",
      action,
      entityType,
      entityId,
      before: changes.before,
      after: changes.after ?? {},
      ip: metadata.ip,
      requestId: metadata.requestId,
    },
  });
}

async function assertNotLastOwner(
  tx: Tx,
  tenantId: string,
  membership: {
    role: { code: string; isSystem: boolean; tenantId: string | null };
  },
) {
  if (!isOwnerRole(membership.role)) return;

  const ownerCount = await tx.membership.count({
    where: {
      tenantId,
      isActive: true,
      user: { isActive: true },
      role: { code: "OWNER", isSystem: true, tenantId: null },
    },
  });
  if (ownerCount <= 1) {
    throw new AppError(
      409,
      "ERR_LAST_OWNER",
      "Conflict",
      "The last active Workspace Owner cannot be demoted or deactivated.",
    );
  }
}

export async function listPermissions(tenantId: string, query: ListQuery) {
  return withTenantTransaction(tenantId, async (tx) => {
    const where: Prisma.PermissionWhereInput = query.search
      ? {
          OR: [
            { code: { contains: query.search, mode: "insensitive" } },
            { module: { contains: query.search, mode: "insensitive" } },
            { descriptionBn: { contains: query.search } },
            { descriptionEn: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {};
    const orderBy = [
      { [query.sort]: query.order },
      { code: "asc" },
    ] as Prisma.PermissionOrderByWithRelationInput[];
    const [items, total] = await Promise.all([
      tx.permission.findMany({
        where,
        orderBy,
        skip: query.skip,
        take: query.take,
      }),
      tx.permission.count({ where }),
    ]);
    return {
      data: items,
      meta: paginationMeta(query.page, query.pageSize, total),
    };
  });
}

export async function listRoles(tenantId: string, query: ListQuery) {
  return withTenantTransaction(tenantId, async (tx) => {
    const where: Prisma.RoleWhereInput = {
      OR: [{ tenantId: null, isSystem: true }, { tenantId }],
      ...(query.search
        ? {
            AND: [
              {
                OR: [
                  { code: { contains: query.search, mode: "insensitive" } },
                  { nameBn: { contains: query.search } },
                  { nameEn: { contains: query.search, mode: "insensitive" } },
                ],
              },
            ],
          }
        : {}),
    };
    const orderBy = [
      { [query.sort]: query.order },
      { id: "asc" },
    ] as Prisma.RoleOrderByWithRelationInput[];
    const [items, total] = await tx.$transaction([
      tx.role.findMany({
        where,
        include: {
          rolePermissionsByRole: {
            include: {
              permission: {
                select: {
                  code: true,
                  module: true,
                  action: true,
                  scopeType: true,
                },
              },
            },
          },
          _count: { select: { membershipsByRole: true } },
        },
        orderBy,
        skip: query.skip,
        take: query.take,
      }),
      tx.role.count({ where }),
    ]);
    return {
      data: items,
      meta: paginationMeta(query.page, query.pageSize, total),
    };
  });
}

export async function createCustomRole(
  tenantId: string,
  actor: AccessActor,
  input: RoleCreateInput,
  metadata: AuditMetadata,
) {
  return withTenantTransaction(tenantId, async (tx) => {
    const baseRole = input.baseRoleId
      ? await getAssignableRole(tx, tenantId, input.baseRoleId)
      : null;
    const permissionCodes = input.permissionCodes
      ? await assertPermissionCodes(tx, input.permissionCodes)
      : baseRole
        ? baseRole.rolePermissionsByRole.map((entry) => entry.permissionCode)
        : [];
    assertGrantAuthority(actor, permissionCodes);
    const duplicate = await tx.role.findFirst({
      where: { tenantId, code: input.code },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError(
        409,
        "ERR_ROLE_CODE_EXISTS",
        "Conflict",
        "This role code already exists.",
      );
    }

    const role = await tx.role.create({
      data: {
        tenantId,
        code: input.code,
        nameBn: input.nameBn,
        nameEn: input.nameEn,
        description: input.description,
        baseRoleId: input.baseRoleId,
        isSystem: false,
      },
    });
    await tx.rolePermission.createMany({
      data: permissionCodes.map((permissionCode) => ({
        roleId: role.id,
        permissionCode,
      })),
    });
    await audit(
      tx,
      tenantId,
      actor.userId,
      "access.role.create",
      "role",
      role.id,
      metadata,
      {
        after: { code: role.code, permissionCodes },
      },
    );
    return getAssignableRole(tx, tenantId, role.id);
  });
}

export async function updateCustomRole(
  tenantId: string,
  roleId: string,
  actor: AccessActor,
  input: RoleUpdateInput,
  metadata: AuditMetadata,
) {
  return withTenantTransaction(tenantId, async (tx) => {
    const role = await tx.role.findFirst({
      where: { id: roleId, tenantId, isSystem: false },
      include: { rolePermissionsByRole: { select: { permissionCode: true } } },
    });
    if (!role) {
      throw new AppError(
        404,
        "ERR_CUSTOM_ROLE_NOT_FOUND",
        "Not Found",
        "Custom role not found.",
      );
    }

    const permissionCodes = input.permissionCodes
      ? await assertPermissionCodes(tx, input.permissionCodes)
      : undefined;
    if (permissionCodes) assertGrantAuthority(actor, permissionCodes);

    const updated = await tx.role.update({
      where: { id: role.id },
      data: {
        ...(input.nameBn !== undefined ? { nameBn: input.nameBn } : {}),
        ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
      },
    });
    if (permissionCodes) {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      await tx.rolePermission.createMany({
        data: permissionCodes.map((permissionCode) => ({
          roleId: role.id,
          permissionCode,
        })),
      });
    }
    await audit(
      tx,
      tenantId,
      actor.userId,
      "access.role.update",
      "role",
      role.id,
      metadata,
      {
        before: {
          nameBn: role.nameBn,
          nameEn: role.nameEn,
          description: role.description,
          permissionCodes: role.rolePermissionsByRole.map(
            (entry) => entry.permissionCode,
          ),
        },
        after: {
          nameBn: updated.nameBn,
          nameEn: updated.nameEn,
          description: updated.description,
          permissionCodes:
            permissionCodes ??
            role.rolePermissionsByRole.map((entry) => entry.permissionCode),
        },
      },
    );
    return getAssignableRole(tx, tenantId, role.id);
  });
}

export async function deleteCustomRole(
  tenantId: string,
  roleId: string,
  actor: AccessActor,
  metadata: AuditMetadata,
) {
  await withTenantTransaction(tenantId, async (tx) => {
    const role = await tx.role.findFirst({
      where: { id: roleId, tenantId, isSystem: false },
      include: { rolePermissionsByRole: { select: { permissionCode: true } } },
    });
    if (!role) {
      throw new AppError(
        404,
        "ERR_CUSTOM_ROLE_NOT_FOUND",
        "Not Found",
        "Custom role not found.",
      );
    }
    assertCanAssignRole(actor, role);

    const [membershipCount, inviteCount, derivedRoleCount] = await Promise.all([
      tx.membership.count({ where: { roleId } }),
      tx.invite.count({ where: { roleId } }),
      tx.role.count({ where: { baseRoleId: roleId } }),
    ]);
    if (membershipCount || inviteCount || derivedRoleCount) {
      throw new AppError(
        409,
        "ERR_ROLE_IN_USE",
        "Conflict",
        "A role assigned to users, invitations, or derived roles cannot be deleted.",
      );
    }

    await tx.role.delete({ where: { id: roleId } });
    await audit(
      tx,
      tenantId,
      actor.userId,
      "access.role.delete",
      "role",
      roleId,
      metadata,
      {
        before: {
          code: role.code,
          permissionCodes: role.rolePermissionsByRole.map(
            (entry) => entry.permissionCode,
          ),
        },
        after: {},
      },
    );
  });
}

export async function listUsers(tenantId: string, query: ListQuery) {
  return withTenantTransaction(tenantId, async (tx) => {
    const where: Prisma.UserWhereInput = {
      tenantId,
      kind: "STAFF",
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { email: { contains: query.search, mode: "insensitive" } },
              { phone: { contains: query.search } },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.UserOrderByWithRelationInput[] =
      query.sort === "name"
        ? [{ name: query.order }, { id: "asc" }]
        : query.sort === "email"
          ? [{ email: query.order }, { id: "asc" }]
          : [{ createdAt: query.order }, { id: "asc" }];
    const [items, total] = await Promise.all([
      tx.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          locale: true,
          theme: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          membershipsByUser: {
            where: { tenantId },
            select: {
              id: true,
              scopeAll: true,
              isActive: true,
              createdAt: true,
              role: {
                select: {
                  id: true,
                  code: true,
                  nameBn: true,
                  nameEn: true,
                  isSystem: true,
                },
              },
              membershipPropertyScopesByMembership: {
                select: {
                  propertyId: true,
                  property: { select: { name: true, code: true } },
                },
              },
            },
          },
        },
        orderBy,
        skip: query.skip,
        take: query.take,
      }),
      tx.user.count({ where }),
    ]);
    return {
      data: items,
      meta: paginationMeta(query.page, query.pageSize, total),
    };
  });
}

export async function createStaffUser(
  tenantId: string,
  actor: AccessActor,
  input: StaffUserCreateInput,
  metadata: AuditMetadata,
) {
  assertScopeInput(input);
  const passwordHash = await bcrypt.hash(input.password, 12);
  return withTenantTransaction(tenantId, async (tx) => {
    const role = await getAssignableRole(tx, tenantId, input.roleId);
    if (isOwnerRole(role)) {
      throw new AppError(422, "ERR_OWNER_ROLE_PROTECTED", "Validation Error", "A Workspace Owner cannot be created from the staff form.");
    }
    assertCanAssignRole(actor, role);
    const propertyIds = input.scopeAll
      ? []
      : await assertPropertiesBelongToTenant(tx, tenantId, input.propertyIds);
    const email = input.email?.trim().toLowerCase();
    const phone = input.phone ? normalizePhone(input.phone) : undefined;
    const existing = await tx.user.findFirst({
      where: { tenantId, kind: "STAFF", OR: [
        ...(email ? [{ email }] : []),
        ...(phone ? [{ phone }] : []),
      ] },
      select: { id: true },
    });
    if (existing) {
      throw new AppError(409, "ERR_STAFF_USER_EXISTS", "Conflict", "A staff account already exists with this email or phone.");
    }
    const user = await tx.user.create({
      data: { tenantId, kind: "STAFF", name: input.name, email, phone, passwordHash, isActive: true },
      select: { id: true, name: true, email: true, phone: true, isActive: true },
    });
    const membership = await tx.membership.create({
      data: { tenantId, userId: user.id, roleId: role.id, scopeAll: input.scopeAll, isActive: true },
      select: { id: true, roleId: true, scopeAll: true, isActive: true },
    });
    if (propertyIds.length) {
      await tx.membershipPropertyScope.createMany({
        data: propertyIds.map((propertyId) => ({ tenantId, membershipId: membership.id, propertyId })),
      });
    }
    await audit(tx, tenantId, actor.userId, "access.staff.create", "user", user.id, metadata, {
      after: { name: user.name, email: user.email, phone: user.phone, roleId: role.id, scopeAll: input.scopeAll, propertyIds },
    });
    return { ...user, membershipsByUser: [{ ...membership, role: { id: role.id, code: role.code, nameBn: role.nameBn, nameEn: role.nameEn, isSystem: role.isSystem }, membershipPropertyScopesByMembership: propertyIds.map((propertyId) => ({ propertyId })) }] };
  });
}

export async function deleteStaffUser(
  tenantId: string,
  targetUserId: string,
  actor: AccessActor,
  metadata: AuditMetadata,
) {
  return withTenantTransaction(tenantId, async (tx) => {
    const membership = await tx.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId: targetUserId } },
      include: { role: true, user: { select: { id: true, name: true, email: true, phone: true, kind: true } } },
    });
    if (!membership || membership.user.kind !== "STAFF") {
      throw new AppError(404, "ERR_STAFF_USER_NOT_FOUND", "Not Found", "Staff user not found.");
    }
    if (isOwnerRole(membership.role)) {
      throw new AppError(403, "ERR_OWNER_PROTECTED", "Forbidden", "A Workspace Owner cannot be deleted.");
    }
    await audit(tx, tenantId, actor.userId, "access.staff.delete", "user", targetUserId, metadata, {
      before: { name: membership.user.name, email: membership.user.email, phone: membership.user.phone, roleId: membership.roleId },
      after: { deleted: true },
    });
    await tx.session.updateMany({ where: { tenantId, userId: targetUserId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.membershipPropertyScope.deleteMany({ where: { tenantId, membershipId: membership.id } });
    await tx.membership.delete({ where: { id: membership.id } });
    await tx.user.update({ where: { tenantId_id: { tenantId, id: targetUserId } }, data: { isActive: false, deletedAt: new Date() } });
  });
}

export async function assignMemberAccess(
  tenantId: string,
  targetUserId: string,
  actor: AccessActor,
  input: MemberAccessInput,
  metadata: AuditMetadata,
) {
  assertScopeInput(input);
  return withTenantTransaction(tenantId, async (tx) => {
    const [targetUser, targetMembership, nextRole] = await Promise.all([
      tx.user.findFirst({
        where: { id: targetUserId, tenantId, kind: "STAFF", deletedAt: null },
      }),
      tx.membership.findUnique({
        where: { tenantId_userId: { tenantId, userId: targetUserId } },
        include: {
          role: true,
          membershipPropertyScopesByMembership: {
            select: { propertyId: true },
          },
        },
      }),
      getAssignableRole(tx, tenantId, input.roleId),
    ]);
    if (!targetUser) {
      throw new AppError(
        404,
        "ERR_STAFF_USER_NOT_FOUND",
        "Not Found",
        "Staff user not found.",
      );
    }
    if (targetMembership && isOwnerRole(targetMembership.role)) {
      throw new AppError(403, "ERR_OWNER_PROTECTED", "Forbidden", "A Workspace Owner's access cannot be changed here.");
    }
    assertCanAssignRole(actor, nextRole);
    if (
      targetMembership &&
      isOwnerRole(targetMembership.role) &&
      !isOwnerRole(nextRole)
    ) {
      await assertNotLastOwner(tx, tenantId, targetMembership);
    }
    const propertyIds = input.scopeAll
      ? []
      : await assertPropertiesBelongToTenant(tx, tenantId, input.propertyIds);

    if (input.name && input.name !== targetUser.name) {
      await tx.user.update({
        where: { tenantId_id: { tenantId, id: targetUserId } },
        data: { name: input.name },
      });
    }

    const membership = await tx.membership.upsert({
      where: { tenantId_userId: { tenantId, userId: targetUserId } },
      create: {
        tenantId,
        userId: targetUserId,
        roleId: nextRole.id,
        scopeAll: input.scopeAll,
        isActive: true,
      },
      update: {
        roleId: nextRole.id,
        scopeAll: input.scopeAll,
        isActive: true,
      },
    });
    await tx.membershipPropertyScope.deleteMany({
      where: { tenantId, membershipId: membership.id },
    });
    if (propertyIds.length > 0) {
      await tx.membershipPropertyScope.createMany({
        data: propertyIds.map((propertyId) => ({
          tenantId,
          membershipId: membership.id,
          propertyId,
        })),
      });
    }
    await tx.session.updateMany({
      where: { tenantId, userId: targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await audit(
      tx,
      tenantId,
      actor.userId,
      "access.membership.assign",
      "membership",
      membership.id,
      metadata,
      {
        before: targetMembership
          ? {
              name: targetUser.name,
              roleId: targetMembership.roleId,
              scopeAll: targetMembership.scopeAll,
              propertyIds:
                targetMembership.membershipPropertyScopesByMembership.map(
                  (scope) => scope.propertyId,
                ),
            }
          : {},
        after: {
          userId: targetUserId,
          name: input.name ?? targetUser.name,
          roleId: nextRole.id,
          scopeAll: input.scopeAll,
          propertyIds,
        },
      },
    );
    return membership;
  });
}

export async function setMemberStatus(
  tenantId: string,
  targetUserId: string,
  actor: AccessActor,
  isActive: boolean,
  metadata: AuditMetadata,
) {
  return withTenantTransaction(tenantId, async (tx) => {
    const membership = await tx.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId: targetUserId } },
      include: {
        role: true,
        user: { select: { id: true, kind: true, isActive: true, name: true, deletedAt: true } },
      },
    });
    if (!membership || membership.user.kind !== "STAFF" || membership.user.deletedAt) {
      throw new AppError(
        404,
        "ERR_STAFF_USER_NOT_FOUND",
        "Not Found",
        "Staff user not found.",
      );
    }
    if (isOwnerRole(membership.role)) {
      throw new AppError(403, "ERR_OWNER_PROTECTED", "Forbidden", "A Workspace Owner cannot be deactivated here.");
    }
    if (!isActive) await assertNotLastOwner(tx, tenantId, membership);

    await tx.user.update({
      where: { tenantId_id: { tenantId, id: targetUserId } },
      data: { isActive },
    });
    const updated = await tx.membership.update({
      where: { id: membership.id },
      data: { isActive },
    });
    if (!isActive) {
      await tx.session.updateMany({
        where: { tenantId, userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await audit(
      tx,
      tenantId,
      actor.userId,
      "access.member.status",
      "membership",
      membership.id,
      metadata,
      {
        before: {
          userId: targetUserId,
          isActive: membership.isActive,
          userActive: membership.user.isActive,
        },
        after: { userId: targetUserId, isActive },
      },
    );
    return updated;
  });
}

export async function listInvites(tenantId: string, query: ListQuery) {
  return withTenantTransaction(tenantId, async (tx) => {
    await tx.invite.updateMany({
      where: { tenantId, status: "PENDING", expiresAt: { lte: new Date() } },
      data: { status: "EXPIRED" },
    });
    const where: Prisma.InviteWhereInput = {
      tenantId,
      ...(query.search
        ? {
            OR: [
              { email: { contains: query.search, mode: "insensitive" } },
              { phone: { contains: query.search } },
            ],
          }
        : {}),
    };
    const orderBy = [
      { [query.sort]: query.order },
      { id: "asc" },
    ] as Prisma.InviteOrderByWithRelationInput[];
    const [items, total] = await Promise.all([
      tx.invite.findMany({
        where,
        select: {
          id: true,
          email: true,
          phone: true,
          scopeAll: true,
          propertyIds: true,
          status: true,
          expiresAt: true,
          acceptedAt: true,
          createdAt: true,
          role: {
            select: { id: true, code: true, nameBn: true, nameEn: true },
          },
          invitedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy,
        skip: query.skip,
        take: query.take,
      }),
      tx.invite.count({ where }),
    ]);
    return {
      data: items,
      meta: paginationMeta(query.page, query.pageSize, total),
    };
  });
}

export async function createStaffInvite(
  tenantId: string,
  actor: AccessActor,
  input: InviteCreateInput,
  metadata: AuditMetadata,
) {
  assertScopeInput(input);
  return withTenantTransaction(tenantId, async (tx) => {
    const contact = normalizeContact(input);
    const role = await getAssignableRole(tx, tenantId, input.roleId);
    assertCanAssignRole(actor, role);
    const propertyIds = input.scopeAll
      ? []
      : await assertPropertiesBelongToTenant(tx, tenantId, input.propertyIds);
    const contactClauses: Prisma.InviteWhereInput[] = [];
    const userContactClauses: Prisma.UserWhereInput[] = [];
    if (contact.email) contactClauses.push({ email: contact.email });
    if (contact.phone) contactClauses.push({ phone: contact.phone });
    if (contact.email) userContactClauses.push({ email: contact.email });
    if (contact.phone) userContactClauses.push({ phone: contact.phone });

    const existingUser = await tx.user.findFirst({
      where: {
        tenantId,
        kind: "STAFF",
        OR: userContactClauses,
      },
      select: { id: true },
    });
    if (existingUser) {
      throw new AppError(
        409,
        "ERR_STAFF_USER_EXISTS",
        "Conflict",
        "A staff user already has this contact. Assign their role directly instead.",
      );
    }

    // Plan limit: active staff + অন্য contact এর pending invite (এই contact এর পুরনো invite নিচে revoke হবে)
    await assertWithinLimit(tx, tenantId, "max_staff_users", async () => {
      const [usage, pendingInvites] = await Promise.all([
        countTenantUsage(tx, tenantId),
        tx.invite.count({
          where: {
            tenantId,
            status: "PENDING",
            expiresAt: { gt: new Date() },
            NOT: { OR: contactClauses },
            // account-setup invite (পাসওয়ার্ডহীন Owner নিজেকে) আগেই membership এ গোনা হয়েছে
            invitedBy: { passwordHash: { not: null } },
          },
        }),
      ]);
      return usage.max_staff_users + pendingInvites;
    });

    await tx.invite.updateMany({
      where: { tenantId, status: "PENDING", OR: contactClauses },
      data: { status: "REVOKED" },
    });
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
    const invite = await tx.invite.create({
      data: {
        tenantId,
        invitedById: actor.userId,
        email: contact.email,
        phone: contact.phone,
        roleId: role.id,
        scopeAll: input.scopeAll,
        propertyIds,
        tokenHash: inviteTokenHash(token),
        expiresAt,
      },
      select: {
        id: true,
        email: true,
        phone: true,
        roleId: true,
        scopeAll: true,
        propertyIds: true,
        expiresAt: true,
      },
    });
    await audit(
      tx,
      tenantId,
      actor.userId,
      "access.invite.create",
      "invite",
      invite.id,
      metadata,
      {
        after: {
          email: invite.email,
          phone: invite.phone,
          roleId: role.id,
          scopeAll: invite.scopeAll,
          propertyIds,
          expiresAt: expiresAt.toISOString(),
        },
      },
    );
    return { invite, token };
  });
}

export async function revokeStaffInvite(
  tenantId: string,
  inviteId: string,
  actor: AccessActor,
  metadata: AuditMetadata,
) {
  return withTenantTransaction(tenantId, async (tx) => {
    const invite = await tx.invite.findFirst({
      where: { id: inviteId, tenantId, status: "PENDING" },
      select: { id: true, email: true, phone: true, roleId: true },
    });
    if (!invite) {
      throw new AppError(
        404,
        "ERR_INVITE_NOT_FOUND",
        "Not Found",
        "Pending invitation not found.",
      );
    }
    const updated = await tx.invite.update({
      where: { id: invite.id },
      data: { status: "REVOKED" },
    });
    await audit(
      tx,
      tenantId,
      actor.userId,
      "access.invite.revoke",
      "invite",
      invite.id,
      metadata,
      {
        before: {
          email: invite.email,
          phone: invite.phone,
          roleId: invite.roleId,
        },
        after: { status: "REVOKED" },
      },
    );
    return updated;
  });
}

export async function acceptStaffInvite(
  tenant: TenantContext,
  input: InviteAcceptInput,
  metadata: AuditMetadata,
) {
  const tokenHash = inviteTokenHash(input.token);
  const passwordHash = await bcrypt.hash(input.password, 12);
  return withTenantTransaction(tenant.id, async (tx) => {
    const invite = await tx.invite.findFirst({
      where: { tokenHash, tenantId: tenant.id },
      include: { role: true },
    });
    if (
      !invite ||
      invite.status !== "PENDING" ||
      invite.expiresAt <= new Date()
    ) {
      if (invite?.status === "PENDING" && invite.expiresAt <= new Date()) {
        await tx.invite.update({
          where: { id: invite.id },
          data: { status: "EXPIRED" },
        });
      }
      throw new AppError(
        404,
        "ERR_INVITE_INVALID",
        "Not Found",
        "This staff invitation is invalid or expired.",
      );
    }

    const contactClauses: Prisma.UserWhereInput[] = [];
    if (invite.email) contactClauses.push({ email: invite.email });
    if (invite.phone) contactClauses.push({ phone: invite.phone });
    const existingUser = await tx.user.findFirst({
      where: { tenantId: tenant.id, kind: "STAFF", OR: contactClauses },
      select: { id: true, passwordHash: true },
    });

    // Owner self-invite শুধুই account setup বা platform-issued password reset link।
    const isOwnerSelfInvite = Boolean(
      existingUser &&
      invite.invitedById === existingUser.id &&
      invite.role.code === "OWNER" &&
      invite.scopeAll,
    );
    if (existingUser && isOwnerSelfInvite) {
      const claimed = await tx.invite.updateMany({
        where: { id: invite.id, status: "PENDING", expiresAt: { gt: new Date() } },
        data: { status: "ACCEPTED", acceptedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new AppError(409, "ERR_INVITE_ALREADY_USED", "Conflict", "This invitation has already been used.");
      }
      const user = await tx.user.update({
        where: { id: existingUser.id },
        data: {
          passwordHash,
          ...(existingUser.passwordHash === null ? { isActive: true } : {}),
        },
        select: { id: true, name: true, email: true, phone: true },
      });
      await tx.session.updateMany({
        where: { tenantId: tenant.id, userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      const membership = await tx.membership.findUniqueOrThrow({
        where: { tenantId_userId: { tenantId: tenant.id, userId: user.id } },
        select: { id: true, roleId: true, scopeAll: true },
      });
      await audit(tx, tenant.id, user.id, existingUser.passwordHash === null ? "access.account_setup.accept" : "access.owner_password_reset.accept", "invite", invite.id, metadata, {
        after: { userId: user.id, membershipId: membership.id },
      });
      return { user, membership };
    }

    if (existingUser) {
      throw new AppError(
        409,
        "ERR_STAFF_USER_EXISTS",
        "Conflict",
        "An account already exists for this invitation. Ask a Workspace Owner to assign its role.",
      );
    }

    if (!input.name) {
      throw new AppError(422, "ERR_NAME_REQUIRED", "Validation Error", "Enter your name to accept this invitation.");
    }

    const propertyIds = invite.scopeAll
      ? []
      : await assertPropertiesBelongToTenant(tx, tenant.id, invite.propertyIds);
    const accepted = await tx.invite.updateMany({
      where: {
        id: invite.id,
        status: "PENDING",
        expiresAt: { gt: new Date() },
      },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    if (accepted.count !== 1) {
      throw new AppError(
        409,
        "ERR_INVITE_ALREADY_USED",
        "Conflict",
        "This staff invitation has already been used.",
      );
    }

    const user = await tx.user.create({
      data: {
        tenantId: tenant.id,
        kind: "STAFF",
        name: input.name,
        email: invite.email,
        phone: invite.phone,
        passwordHash,
      },
      select: { id: true, name: true, email: true, phone: true },
    });
    const membership = await tx.membership.create({
      data: {
        tenantId: tenant.id,
        userId: user.id,
        roleId: invite.roleId,
        scopeAll: invite.scopeAll,
        isActive: true,
      },
      select: { id: true, roleId: true, scopeAll: true },
    });
    if (propertyIds.length > 0) {
      await tx.membershipPropertyScope.createMany({
        data: propertyIds.map((propertyId) => ({
          tenantId: tenant.id,
          membershipId: membership.id,
          propertyId,
        })),
      });
    }
    await audit(
      tx,
      tenant.id,
      user.id,
      "access.invite.accept",
      "invite",
      invite.id,
      metadata,
      {
        after: {
          userId: user.id,
          membershipId: membership.id,
          roleId: invite.roleId,
        },
      },
    );
    return { user, membership };
  });
}
