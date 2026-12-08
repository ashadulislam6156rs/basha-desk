import { apiClient } from "@/lib/api/axios-instance";

export type WorkspacePlanEntitlement = { key: string; valueInt: number | null; valueBool: boolean | null; isUnlimited: boolean };
export type WorkspacePlatformPayment = { id: string; amount: string; method: string; reference: string | null; paidAt: string };
export type WorkspacePlatformInvoice = {
  id: string;
  number: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
  subtotal: string;
  discountAmount: string;
  offerName: string | null;
  offerCode: string | null;
  currency: string;
  status: "DRAFT" | "ISSUED" | "PAID" | "VOID";
  dueDate: string;
  issuedAt: string | null;
  paidAt: string | null;
  platformPaymentsByPlatformInvoice: WorkspacePlatformPayment[];
};
export type WorkspaceSubscriptionInfo = {
  tenant: { id: string; slug: string; name: string; status: string; currency: string } | null;
  subscription: null | {
    status: string;
    trialEndsAt: string | null;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    plan: { code: string; nameBn: string; nameEn: string; priceMonthly: string | null; currency: string; planEntitlementsByPlan: WorkspacePlanEntitlement[] };
  };
  invoices: WorkspacePlatformInvoice[];
  offers: {
    applied: Array<{ id: string; status: "ACTIVE" | "EXHAUSTED"; monthsUsed: number; discountTotal: string; name: string; description: string | null; type: "PERCENT" | "FIXED"; value: string; duration: "ONCE" | "MONTHS" | "FOREVER"; durationMonths: number | null; endsAt: string | null }>;
    available: Array<{ id: string; name: string; description: string | null; type: "PERCENT" | "FIXED"; value: string; duration: "ONCE" | "MONTHS" | "FOREVER"; durationMonths: number | null; endsAt: string | null }>;
  };
};

export async function getWorkspaceSubscription() {
  const response = await apiClient.get<WorkspaceSubscriptionInfo>("/subscription");
  return response.data;
}
export async function redeemPromoCode(code: string) {
  const response = await apiClient.post<{ offer: { name: string } }>("/subscription/offers/redeem", { code });
  return response.data.offer;
}
