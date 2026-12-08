import { apiClient } from "@/lib/api/axios-instance";
import { cleanParams } from "@/hooks/use-list-params";
import type { ListParams, PageMeta } from "@/lib/api/types";

export type PaymentMethod = "CASH" | "BKASH" | "NAGAD" | "ROCKET" | "BANK" | "CARD" | "OTHER";
export type RecordedPayment = {
  id: string;
  receiptNumber: string;
  status: "RECORDED" | "VOID";
  amount: string;
  currency: string;
  method: PaymentMethod;
  reference: string | null;
  paidAt: string;
  renter: { id: string; fullName: string };
  property: { id: string; name: string };
  allocations: Array<{ kind: "INVOICE" | "CREDIT"; amount: string; invoice: { id: string; number: string | null } | null }>;
};

export async function listPayments(params: ListParams) {
  const response = await apiClient.get<{ items: RecordedPayment[]; meta: PageMeta & { totalRecorded: string } }>("/payments", { params: cleanParams(params) });
  return response.data;
}

export async function voidPayment(id: string, reason: string) {
  const response = await apiClient.post<RecordedPayment>(`/payments/${id}/void`, { reason });
  return response.data;
}

export async function recordInvoicePayment(input: { agreementId: string; invoiceId: string; amount: string; method: PaymentMethod; reference?: string; paidAt?: string; notes?: string }, idempotencyKey: string) {
  const response = await apiClient.post<RecordedPayment>("/payments", input, { headers: { "Idempotency-Key": idempotencyKey } });
  return response.data;
}
