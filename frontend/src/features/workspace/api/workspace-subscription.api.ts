import { apiClient } from "@/lib/api/axios-instance";

export type WorkspacePlanEntitlement = { key: string; valueInt: number | null; valueBool: boolean | null; isUnlimited: boolean };
export type WorkspacePlatformPayment = { id: string; amount: string; method: string; reference: string | null; paidAt: string };
export type WorkspacePlatformInvoice = {
  id: string;
  number: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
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
};

export async function getWorkspaceSubscription() {
  const response = await apiClient.get<WorkspaceSubscriptionInfo>("/subscription");
  return response.data;
}
