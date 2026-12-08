import { apiClient } from "@/lib/api/axios-instance";
import type { PageMeta } from "@/lib/api/types";

export type PlatformInvoiceStatus = "DRAFT" | "ISSUED" | "PAID" | "VOID";
export type PlatformInvoicePayment = { id: string; amount: string; method: "CASH" | "BKASH" | "NAGAD" | "ROCKET" | "BANK" | "CARD" | "OTHER"; reference: string | null; paidAt: string };
export type PlatformInvoice = {
  id: string; number: string; tenantId: string; subscriptionId: string;
  periodStart: string; periodEnd: string; amount: string; currency: string;
  status: PlatformInvoiceStatus; dueDate: string; issuedAt: string | null; paidAt: string | null; createdAt: string;
  tenant: { id: string; slug: string; name: string };
  platformPaymentsByPlatformInvoice: PlatformInvoicePayment[];
};
export type InvoiceFilters = { search?: string; status?: PlatformInvoiceStatus; page?: number; pageSize?: number; sort?: string; order?: "asc" | "desc" };
export type PlanEntitlement = { key: "max_properties" | "max_spaces" | "max_staff_users" | "sms_monthly" | "custom_domain" | "data_import" | "ai_assistant"; valueInt: number | null; valueBool: boolean | null; isUnlimited: boolean };
export type PlatformPlan = { id: string; code: string; nameBn: string; nameEn: string; priceMonthly: string | number | null; currency: string; isActive: boolean; entitlements: PlanEntitlement[] };

export async function listPlatformInvoices(params: InvoiceFilters) {
  const response = await apiClient.get<{ data: PlatformInvoice[]; meta: PageMeta }>("/platform/billing/invoices", { params });
  return response.data;
}
export async function createPlatformInvoice(input: { tenantId: string; months: number; amount?: number; dueInDays: number }) {
  const response = await apiClient.post<PlatformInvoice>("/platform/billing/invoices", input);
  return response.data;
}
export async function markPlatformInvoicePaid(id: string, input: { method: "CASH" | "BKASH" | "NAGAD" | "ROCKET" | "BANK" | "CARD" | "OTHER"; reference?: string }) {
  const response = await apiClient.post(`/platform/billing/invoices/${id}/mark-paid`, input);
  return response.data;
}
export async function voidPlatformInvoice(id: string, reason: string) {
  const response = await apiClient.post(`/platform/billing/invoices/${id}/void`, { reason });
  return response.data;
}
export async function listAdminPlatformPlans() {
  const response = await apiClient.get<{ data: PlatformPlan[] }>("/platform/billing/plans", { params: { includeInactive: true } });
  return response.data.data;
}
export type PlatformPlanInput = Omit<PlatformPlan, "id" | "entitlements"> & { entitlements: PlanEntitlement[] };
export async function savePlatformPlan(id: string | null, input: PlatformPlanInput) {
  const response = id
    ? await apiClient.patch<{ plan: PlatformPlan }>(`/platform/billing/plans/${id}`, input)
    : await apiClient.post<{ plan: PlatformPlan }>("/platform/billing/plans", input);
  return response.data.plan;
}
