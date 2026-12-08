import type { PageMeta } from "@/lib/api/types";
import { apiClient } from "@/lib/api/axios-instance";

export type TenantStatus = "PROVISIONING" | "PROVISION_FAILED" | "READY" | "SUSPENDED" | "CANCELLED" | "ARCHIVED";

export type PlatformTenant = {
  id: string;
  slug: string;
  name: string;
  status: TenantStatus;
  createdAt: string;
  subscription: null | {
    status: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    plan: { code: string; nameEn: string };
  };
};

export type PlatformPlan = { id: string; code: string; nameBn: string; nameEn: string; priceMonthly: string | number | null };

export async function listPlatformTenants(params: { search?: string; page?: number; pageSize?: number; status?: TenantStatus }) {
  const response = await apiClient.get<{ data: PlatformTenant[]; meta: PageMeta }>("/platform/tenants", { params });
  return response.data;
}

export async function getPlatformTenant(id: string) {
  const response = await apiClient.get<{
    tenant: PlatformTenant & { statusReason: string | null };
    domains: Array<{ hostname: string; isPrimary: boolean; isActive: boolean }>;
    owner: null | { name: string; email: string | null; phone: string | null; lastLoginAt: string | null; accountSetupPending: boolean };
    subscription: null | { status: string; trialEndsAt: string | null; plan: { code: string; nameEn: string } };
  }>(`/platform/tenants/${id}`);
  return response.data;
}

export async function listPlatformPlans() {
  const response = await apiClient.get<{ data: PlatformPlan[] }>("/platform/billing/plans");
  return response.data.data;
}

export async function checkPlatformTenantSlug(slug: string) {
  const response = await apiClient.get<{ slug: string; available: boolean; reason: "invalid" | "reserved" | "taken" | null }>("/platform/tenants/slug-availability", { params: { slug } });
  return response.data;
}

export async function changePlatformTenantPlan(tenantId: string, planCode: string) {
  const response = await apiClient.patch(`/platform/tenants/${tenantId}/plan`, { planCode });
  return response.data;
}

export async function createPlatformTenant(input: {
  name: string;
  slug: string;
  planCode: string;
  owner: { name: string; email?: string; phone?: string; password?: string };
}) {
  const response = await apiClient.post<{
    tenant: PlatformTenant;
    hostname: string;
    owner: { name: string; email: string | null; phone: string | null };
    ownerSetup: null | { setupUrl: string; expiresAt: string; delivery: string };
    subscription: { planCode: string; status: string; trialEndsAt: string };
  }>("/platform/tenants", input);
  return response.data;
}

export async function suspendPlatformTenant(tenantId: string, reason: string) {
  const response = await apiClient.post(`/platform/tenants/${tenantId}/suspend`, { reason });
  return response.data;
}

export async function reactivatePlatformTenant(tenantId: string) {
  const response = await apiClient.post(`/platform/tenants/${tenantId}/reactivate`);
  return response.data;
}

export async function createOwnerSetupLink(tenantId: string) {
  const response = await apiClient.post<{ setupUrl: string; expiresAt: string; delivery: string }>(`/platform/tenants/${tenantId}/owner-setup-link`);
  return response.data;
}

export async function createOwnerPasswordResetLink(tenantId: string) {
  const response = await apiClient.post<{ setupUrl: string; expiresAt: string; delivery: string }>(`/platform/tenants/${tenantId}/owner-password-reset-link`);
  return response.data;
}
