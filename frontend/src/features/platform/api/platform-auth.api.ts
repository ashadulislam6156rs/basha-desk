import { apiClient } from "@/lib/api/axios-instance";
import { resetSessionExpiry } from "@/lib/api/session-expired";

export type PlatformUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  isSuperAdmin?: boolean;
  roleNameEn?: string;
  roleNameBn?: string;
  avatarVersion?: string | null;
  lastLoginAt?: string | null;
  createdAt?: string;
};

type Credentials = { email: string; password: string };

export async function platformLogin(input: Credentials) {
  const response = await apiClient.post<{ user: PlatformUser }>("/platform/auth/login", input);
  resetSessionExpiry();
  return response.data.user;
}

export async function getPlatformMe() {
  const response = await apiClient.get<{ user: PlatformUser }>("/platform/auth/me");
  return response.data.user;
}

export async function platformLogout() {
  await apiClient.post("/platform/auth/logout");
}

export async function updatePlatformProfile(input: { name: string }) {
  const response = await apiClient.patch<{ user: PlatformUser }>("/platform/auth/profile", input);
  return response.data.user;
}

export async function changePlatformPassword(input: { currentPassword: string; newPassword: string }) {
  await apiClient.post("/platform/auth/change-password", input);
}

export async function getPlatformAvatarBlob() {
  const response = await apiClient.get<Blob>("/platform/auth/avatar", { responseType: "blob" });
  return response.data;
}

export async function uploadPlatformAvatar(file: Blob) {
  const response = await apiClient.put<{ user: PlatformUser }>("/platform/auth/avatar", file, { headers: { "Content-Type": "application/octet-stream" } });
  return response.data.user;
}

export async function removePlatformAvatar() {
  await apiClient.delete("/platform/auth/avatar");
}
