import { apiClient } from "@/lib/api/axios-instance";
import type { PageMeta } from "@/lib/api/types";

export type PlatformInvoiceStatus = "DRAFT" | "ISSUED" | "PAID" | "VOID";
export type PlatformInvoicePayment = { id: string; amount: string; method: "CASH" | "BKASH" | "NAGAD" | "ROCKET" | "BANK" | "CARD" | "OTHER"; reference: string | null; paidAt: string };
export type PlatformInvoice = {
  id: string; number: string; tenantId: string; subscriptionId: string;
  periodStart: string; periodEnd: string; amount: string; subtotal: string; discountAmount: string; offerName: string | null; offerCode: string | null; currency: string;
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
export type InvoiceDraftInput = { tenantId: string; months: number; amount?: number; dueInDays: number; promoCode?: string; skipOffers?: boolean };
export type InvoicePreview = { subtotal: number; discount: number; discountMonths: number; total: number; currency: string; months: number; offer: null | { id: string; name: string; code: string | null; source: string } };
export async function previewPlatformInvoice(input: InvoiceDraftInput) {
  const response = await apiClient.post<InvoicePreview>("/platform/billing/invoices/preview", input);
  return response.data;
}
export async function createPlatformInvoice(input: InvoiceDraftInput) {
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

// ---- অফার / ক্যাম্পেইন ----
export type OfferType = "PERCENT" | "FIXED";
export type OfferDuration = "ONCE" | "MONTHS" | "FOREVER";
export type OfferStatus = "ACTIVE" | "SCHEDULED" | "EXPIRED" | "INACTIVE";
export type PlatformOffer = {
  id: string; name: string; description: string | null; code: string | null; type: OfferType; value: string;
  duration: OfferDuration; durationMonths: number | null; autoApply: boolean; startsAt: string; endsAt: string | null;
  maxRedemptions: number | null; perTenantLimit: number; isActive: boolean; status: OfferStatus;
  planIds: string[]; plans: { code: string; nameBn: string; nameEn: string }[];
  redemptionCount: number; paidInvoices: number; netRevenue: string; discountGiven: string; discountPlanned: string;
};
export type OfferInput = {
  name: string; description: string | null; code: string | null; type: OfferType; value: number; duration: OfferDuration; durationMonths: number | null;
  autoApply: boolean; startsAt: string; endsAt: string | null; maxRedemptions: number | null; perTenantLimit: number; isActive: boolean; planIds: string[];
};
export type OfferRedemptionRow = { id: string; tenant: { id: string; slug: string; name: string }; source: string; status: "ACTIVE" | "EXHAUSTED" | "REVOKED"; monthsUsed: number; discountTotal: string; createdAt: string };

export async function listOffers() {
  const response = await apiClient.get<{ data: PlatformOffer[] }>("/platform/billing/offers");
  return response.data.data;
}
export async function saveOffer(id: string | null, input: OfferInput) {
  const response = id
    ? await apiClient.patch<{ offer: PlatformOffer }>(`/platform/billing/offers/${id}`, input)
    : await apiClient.post<{ offer: PlatformOffer }>("/platform/billing/offers", input);
  return response.data.offer;
}
export async function setOfferActive(id: string, isActive: boolean) {
  await apiClient.post(`/platform/billing/offers/${id}/active`, { isActive });
}
export async function listOfferRedemptions(id: string) {
  const response = await apiClient.get<{ data: OfferRedemptionRow[] }>(`/platform/billing/offers/${id}/redemptions`);
  return response.data.data;
}
export async function revokeOfferRedemption(id: string) {
  await apiClient.post(`/platform/billing/offer-redemptions/${id}/revoke`);
}
export async function attachOfferToTenant(tenantId: string, offerId: string) {
  await apiClient.post(`/platform/billing/tenants/${tenantId}/offers`, { offerId });
}
