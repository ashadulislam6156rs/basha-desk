import { cleanParams } from "@/hooks/use-list-params";
import { apiClient } from "@/lib/api/axios-instance";
import type { ListParams, PageMeta } from "@/lib/api/types";

export type DepositItem = { id: string; agreementId: string; agreementNumber: string; agreementStatus: string; agreed: string; balance: string; renter: { id: string; fullName: string }; property: { id: string; name: string } };
export type DepositDetail = DepositItem & { transactions: Array<{ id: string; type: string; amount: string; method: string | null; reference: string | null; reason: string | null; createdAt: string; relatedInvoice: { id: string; number: string | null } | null; createdBy: { id: string; name: string } }> };

export async function listDeposits(params: ListParams) {
  const response = await apiClient.get<{ items: DepositItem[]; meta: PageMeta & { totalHeld: string } }>("/deposits", { params: cleanParams(params) });
  return response.data;
}
export async function getDeposit(id: string) {
  const response = await apiClient.get<{ data: DepositDetail }>(`/deposits/${id}`);
  return response.data.data;
}
export async function adjustDeposit(id: string, input: { invoiceId: string; amount: string; reason?: string }) {
  const response = await apiClient.post<{ data: DepositDetail }>(`/deposits/${id}/adjust`, input);
  return response.data.data;
}
