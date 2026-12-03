import { apiClient } from "@/lib/api/axios-instance";

export type PlatformRole = {
  id: string;
  code: string;
  nameBn: string;
  nameEn: string;
  description: string | null;
  isSuperAdmin: boolean;
  isSystem: boolean;
  isActive: boolean;
  _count?: { platformUsersByRole: number; platformRolePermissionsByRole: number };
};

export type PlatformPermission = {
  code: string;
  module: string;
  action: string;
  descriptionBn: string | null;
  descriptionEn: string | null;
};

export type PlatformTeamUser = {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  lastLoginAt: string | null;
  role: Pick<PlatformRole, "id" | "code" | "nameBn" | "nameEn" | "isSuperAdmin">;
};

export type PlatformInvite = {
  id: string;
  email: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  role: Pick<PlatformRole, "id" | "code" | "nameBn" | "nameEn">;
};

type Page<T> = { data: T[]; meta: { page: number; total: number; totalPages: number } };

export async function listPlatformTeamUsers(search = "") {
  const response = await apiClient.get<Page<PlatformTeamUser>>("/platform/users", { params: { search, pageSize: 100, sort: "email", order: "asc" } });
  return response.data;
}

export async function listPlatformTeamRoles() {
  const response = await apiClient.get<Page<PlatformRole>>("/platform/roles", { params: { pageSize: 100, sort: "code", order: "asc" } });
  return response.data.data;
}

export async function getPlatformTeamRole(id: string) {
  const response = await apiClient.get<{ role: PlatformRole & { permissionCodes: string[] } }>(`/platform/roles/${id}`);
  return response.data.role;
}

export async function listPlatformPermissions() {
  const response = await apiClient.get<{ data: PlatformPermission[] }>("/platform/permissions");
  return response.data.data;
}

export async function listPlatformInvites(search = "") {
  const response = await apiClient.get<Page<PlatformInvite>>("/platform/invites", { params: { search, pageSize: 100, sort: "createdAt", order: "desc" } });
  return response.data;
}

export async function createPlatformInvite(input: { email: string; roleId: string }) {
  const response = await apiClient.post<{ id: string; email: string; role: PlatformRole; expiresAt: string; acceptUrl: string; delivery: string }>("/platform/invites", input);
  return response.data;
}

export async function revokePlatformInvite(id: string) {
  await apiClient.delete(`/platform/invites/${id}`);
}

export async function changePlatformUserRole(id: string, roleId: string) {
  const response = await apiClient.patch<{ user: PlatformTeamUser }>(`/platform/users/${id}/role`, { roleId });
  return response.data.user;
}

export async function setPlatformUserActive(id: string, isActive: boolean) {
  const response = await apiClient.patch<{ user: Pick<PlatformTeamUser, "id" | "isActive"> }>(`/platform/users/${id}/status`, { isActive });
  return response.data.user;
}

export type PlatformRoleInput = {
  code?: string;
  nameBn: string;
  nameEn: string;
  description: string | null;
  permissionCodes: string[];
};

export async function savePlatformRole(id: string | null, input: PlatformRoleInput) {
  if (id) {
    const response = await apiClient.patch<{ role: PlatformRole }>(`/platform/roles/${id}`, {
      nameBn: input.nameBn,
      nameEn: input.nameEn,
      description: input.description,
      permissionCodes: input.permissionCodes,
    });
    return response.data.role;
  }
  const response = await apiClient.post<{ role: PlatformRole }>("/platform/roles", input);
  return response.data.role;
}

export async function deactivatePlatformRole(id: string) {
  await apiClient.delete(`/platform/roles/${id}`);
}
