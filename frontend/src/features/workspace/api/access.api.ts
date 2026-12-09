import { cleanParams } from "@/hooks/use-list-params";
import { apiClient } from "@/lib/api/axios-instance";
import type { DataEnvelope, Paginated } from "@/lib/api/types";
import type { PropertyListItem } from "@/features/properties/api/properties.api";

export type WorkspacePermission = {
  id: string;
  code: string;
  module: string;
  action: string;
  scopeType: string;
  descriptionBn: string | null;
  descriptionEn: string | null;
  sortOrder: number;
};

export type WorkspaceRole = {
  id: string;
  tenantId: string | null;
  code: string;
  nameBn: string;
  nameEn: string;
  description: string | null;
  baseRoleId: string | null;
  isSystem: boolean;
  rolePermissionsByRole: Array<{
    permissionCode: string;
    permission: Pick<WorkspacePermission, "code" | "module" | "action" | "scopeType">;
  }>;
  _count: { membershipsByRole: number };
};

export type WorkspaceMember = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  membershipsByUser: Array<{
    id: string;
    scopeAll: boolean;
    isActive: boolean;
    role: Pick<WorkspaceRole, "id" | "code" | "nameBn" | "nameEn" | "isSystem">;
    membershipPropertyScopesByMembership: Array<{ propertyId: string; property: { name: string; code: string | null } }>;
  }>;
};

export type WorkspaceInvite = {
  id: string;
  email: string | null;
  phone: string | null;
  scopeAll: boolean;
  propertyIds: string[];
  status: "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED";
  expiresAt: string;
  createdAt: string;
  role: Pick<WorkspaceRole, "id" | "code" | "nameBn" | "nameEn">;
};

export async function listWorkspaceRoles() {
  const response = await apiClient.get<Paginated<WorkspaceRole>>("/access/roles", { params: { pageSize: 100, sort: "code", order: "asc" } });
  return response.data;
}

export async function listWorkspacePermissions() {
  const response = await apiClient.get<Paginated<WorkspacePermission>>("/access/permissions", { params: { pageSize: 100, sort: "sortOrder", order: "asc" } });
  return response.data;
}

export async function listWorkspaceMembers(search = "") {
  const response = await apiClient.get<Paginated<WorkspaceMember>>("/access/users", { params: cleanParams({ search, pageSize: 100, sort: "name", order: "asc" }) });
  return response.data;
}

export async function listWorkspaceInvites(search = "") {
  const response = await apiClient.get<Paginated<WorkspaceInvite>>("/access/invites", { params: cleanParams({ search, pageSize: 100, sort: "createdAt", order: "desc" }) });
  return response.data;
}

export async function listAssignableProperties() {
  const response = await apiClient.get<Paginated<PropertyListItem>>("/properties", { params: { pageSize: 100, sort: "name", order: "asc", status: "active" } });
  return response.data.data;
}

export type WorkspaceRoleInput = {
  code: string;
  nameBn: string;
  nameEn: string;
  description?: string;
  baseRoleId?: string;
  permissionCodes: string[];
};

export async function createWorkspaceRole(input: WorkspaceRoleInput) {
  const response = await apiClient.post<DataEnvelope<WorkspaceRole>>("/access/roles", input);
  return response.data.data;
}

export async function updateWorkspaceRole(id: string, input: Omit<WorkspaceRoleInput, "code" | "baseRoleId" | "description"> & { description?: string | null }) {
  const response = await apiClient.patch<DataEnvelope<WorkspaceRole>>(`/access/roles/${id}`, input);
  return response.data.data;
}

export async function deleteWorkspaceRole(id: string) {
  await apiClient.delete(`/access/roles/${id}`);
}

export async function assignWorkspaceMember(id: string, input: { name: string; roleId: string; scopeAll: boolean; propertyIds: string[] }) {
  const response = await apiClient.put<DataEnvelope<unknown>>(`/access/users/${id}/access`, input);
  return response.data.data;
}

export async function createWorkspaceMember(input: { name: string; email?: string; phone?: string; password: string; roleId: string; scopeAll: boolean; propertyIds: string[] }) {
  const response = await apiClient.post<DataEnvelope<WorkspaceMember>>("/access/users", input);
  return response.data.data;
}

export async function deleteWorkspaceMember(id: string) {
  await apiClient.delete(`/access/users/${id}`);
}

export async function setWorkspaceMemberActive(id: string, isActive: boolean) {
  const response = await apiClient.patch<DataEnvelope<unknown>>(`/access/users/${id}/status`, { isActive });
  return response.data.data;
}

export async function createWorkspaceInvite(input: { email?: string; phone?: string; roleId: string; scopeAll: boolean; propertyIds: string[] }) {
  const response = await apiClient.post<DataEnvelope<{ id: string; email: string | null; phone: string | null; expiresAt: string; acceptUrl: string; role: WorkspaceInvite["role"] }>>("/access/invites", input);
  return response.data.data;
}

export async function revokeWorkspaceInvite(id: string) {
  await apiClient.delete(`/access/invites/${id}`);
}
