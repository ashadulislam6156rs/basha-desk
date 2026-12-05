import { apiClient } from "@/lib/api/axios-instance";
import { resetSessionExpiry } from "@/lib/api/session-expired";

export type PlatformUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  isSuperAdmin?: boolean;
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
