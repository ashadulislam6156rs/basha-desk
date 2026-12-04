import { apiClient } from "@/lib/api/axios-instance";
import type { PageMeta } from "@/lib/api/types";

export type SupportScope = "metadata" | "properties" | "finance";
export type SupportAgent = { id: string; name: string; email: string; role: { nameEn: string; code: string } };
export type SupportGrant = {
  id: string; tenantId: string; platformUserId: string; grantedById: string; scope: SupportScope[]; reason: string;
  expiresAt: string; revokedAt: string | null; createdAt: string;
  tenant: { id: string; name: string; slug: string; status: string };
  agent: { id: string; name: string; email: string };
  grantedBy: { id: string; name: string; email: string };
};

export async function listSupportAgents() {
  const response = await apiClient.get<{ data: SupportAgent[] }>("/platform/support/agents");
  return response.data.data;
}
export async function listSupportGrants(params: { status?: "active" | "expired" | "revoked"; search?: string; page?: number; pageSize?: number; sort?: string; order?: "asc" | "desc" }) {
  const response = await apiClient.get<{ data: SupportGrant[]; meta: PageMeta }>("/platform/support/grants", { params });
  return response.data;
}
export async function createSupportGrant(input: { tenantId: string; platformUserId: string; scope: SupportScope[]; reason: string; expiresAt: string }) {
  const response = await apiClient.post<{ grant: SupportGrant }>("/platform/support/grants", input);
  return response.data.grant;
}
export async function revokeSupportGrant(id: string) {
  await apiClient.post(`/platform/support/grants/${id}/revoke`);
}
