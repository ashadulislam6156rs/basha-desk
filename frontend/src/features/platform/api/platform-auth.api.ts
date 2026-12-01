import { apiClient } from "@/lib/api/axios-instance";

export type PlatformUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  isSuperAdmin?: boolean;
};

type Credentials = { email: string; password: string };

export async function platformLogin(input: Credentials & { code?: string }) {
  const response = await apiClient.post<{ user: PlatformUser }>("/platform/auth/login", input);
  return response.data.user;
}

export async function setupPlatformMfa(input: Credentials) {
  const response = await apiClient.post<{ secret: string; otpauthUrl: string }>("/platform/auth/mfa/setup", input);
  return response.data;
}

export async function confirmPlatformMfa(input: Credentials & { code: string }) {
  const response = await apiClient.post<{ user: PlatformUser }>("/platform/auth/mfa/confirm", input);
  return response.data.user;
}

export async function getPlatformMe() {
  const response = await apiClient.get<{ user: PlatformUser }>("/platform/auth/me");
  return response.data.user;
}

export async function platformLogout() {
  await apiClient.post("/platform/auth/logout");
}
