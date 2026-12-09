import {
  apiClient,
  clearDevelopmentTenantSlug,
  persistDevelopmentTenantSlug,
} from "@/lib/api/axios-instance";
import { resetSessionExpiry } from "@/lib/api/session-expired";
import type { LoginRequest, ProfileUpdateInput, TenantProfile } from "../types/auth.types";

type DataEnvelope<T> = { data: T };

export async function getProfile() {
  const response = await apiClient.get<DataEnvelope<TenantProfile>>("/auth/profile");
  return response.data.data;
}

export async function login({ tenantSlug, ...input }: LoginRequest) {
  const response = await apiClient.post<DataEnvelope<TenantProfile>>("/auth/login", input, {
    headers: tenantSlug ? { "X-Tenant-Slug": tenantSlug } : undefined,
  });
  persistDevelopmentTenantSlug(tenantSlug);
  resetSessionExpiry();
  return response.data.data;
}

export async function updateProfile(input: ProfileUpdateInput) {
  const response = await apiClient.patch<DataEnvelope<TenantProfile>>("/auth/profile", input, {
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  return response.data.data;
}

export async function logout() {
  await apiClient.post("/auth/logout", undefined, {
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  clearDevelopmentTenantSlug();
}

export async function changePassword(input: { currentPassword: string; newPassword: string }) {
  await apiClient.post("/auth/change-password", input);
}

export async function getAvatarBlob() {
  const response = await apiClient.get<Blob>("/auth/avatar", { responseType: "blob" });
  return response.data;
}

export async function uploadAvatar(file: Blob) {
  const response = await apiClient.put<DataEnvelope<{ avatarVersion: string | null }>>("/auth/avatar", file, {
    headers: { "Content-Type": "application/octet-stream" },
  });
  return response.data.data;
}

export async function removeAvatar() {
  await apiClient.delete("/auth/avatar");
}
