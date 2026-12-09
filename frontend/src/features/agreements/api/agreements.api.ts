import { apiClient } from "@/lib/api/axios-instance";
import type { DataEnvelope, Paginated } from "@/lib/api/types";

export type AgreementSpaceLine = { id: string; rentAmount: string; fromDate: string; toDate: string | null; isActive: boolean; space: { id: string; code: string; type: string; status: string } };
export type AgreementChargeLine = { id: string; amount: string; frequency: "MONTHLY" | "QUARTERLY" | "YEARLY" | "ONE_TIME"; description: string | null; startDate: string; endDate: string | null; isActive: boolean; chargeType: { id: string; code: string; nameBn: string; nameEn: string; category: string } };
export type Agreement = { id: string; number: string; status: string; startDate: string; endDate: string | null; billingDay: number; dueDays: number; securityDeposit: string; monthlyRent: string; notes: string | null; property: { id: string; name: string }; renter: { id: string; fullName: string; phone: string }; spaces: AgreementSpaceLine[]; charges: AgreementChargeLine[]; version: number; createdAt: string };
export type ChargeType = { id: string; code: string; nameBn: string; nameEn: string; category: string; isActive: boolean };
export type RentAdvance = { id: string; receiptNumber: string; amount: string; method: "CASH" | "BKASH" | "NAGAD" | "ROCKET" | "BANK" | "CARD" | "OTHER"; reference: string | null; paidAt: string; targetMonth: string; applied: string; credit: string; invoiceNumbers: string[]; renter: { fullName: string }; property: { name: string } };

export async function listChargeTypes() {
  const response = await apiClient.get<DataEnvelope<ChargeType[]>>("/charge-types");
  return response.data.data;
}

export async function createChargeType(input: { code: string; nameBn: string; nameEn: string }) {
  const response = await apiClient.post<DataEnvelope<ChargeType>>("/charge-types", input);
  return response.data.data;
}

export async function updateChargeType(id: string, input: { nameBn?: string; nameEn?: string; isTaxable?: boolean; isActive?: boolean }) {
  const response = await apiClient.patch<DataEnvelope<ChargeType>>(`/charge-types/${id}`, input);
  return response.data.data;
}

export async function deleteChargeType(id: string) {
  await apiClient.delete(`/charge-types/${id}`);
}

export async function listAgreements(params: { page?: number; pageSize?: number; status?: string }) {
  const response = await apiClient.get<Paginated<Agreement>>("/agreements", { params });
  return response.data;
}

export type AgreementDraftInput = { renterId: string; spaces: Array<{ spaceId: string; rentAmount: number }>; charges: Array<{ chargeTypeId: string; amount: number; frequency: "MONTHLY" | "QUARTERLY" | "YEARLY" | "ONE_TIME"; description?: string }>; startDate: string; billingDay: number; dueDays: number; securityDeposit: number; notes?: string | null };

export async function bookAgreement(input: AgreementDraftInput) {
  const response = await apiClient.post<DataEnvelope<Agreement>>("/agreements", input);
  return response.data.data;
}

export async function updateAgreement(id: string, input: Partial<AgreementDraftInput> & { version: number; effectiveDate?: string }) {
  const response = await apiClient.patch<DataEnvelope<Agreement>>(`/agreements/${id}`, input);
  return response.data.data;
}

export async function deleteAgreementDraft(id: string) {
  await apiClient.delete(`/agreements/${id}`);
}

export async function activateAgreement(id: string, input: { version: number; depositReceived?: { amount: number; method: "CASH" | "BKASH" | "NAGAD" | "ROCKET" | "BANK" | "CARD" | "OTHER"; reference?: string } }) {
  const response = await apiClient.post<DataEnvelope<Agreement>>(`/agreements/${id}/activate`, input);
  return response.data.data;
}

export async function listRentAdvances(id: string) {
  const response = await apiClient.get<DataEnvelope<RentAdvance[]>>(`/agreements/${id}/rent-advances`);
  return response.data.data;
}

export async function recordRentAdvance(id: string, input: { amount: number; targetMonth: string; method: RentAdvance["method"]; reference?: string; paidAt?: string; notes?: string }) {
  const response = await apiClient.post<DataEnvelope<RentAdvance>>(`/agreements/${id}/rent-advances`, input);
  return response.data.data;
}
