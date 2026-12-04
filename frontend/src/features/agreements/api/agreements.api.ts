import { apiClient } from "@/lib/api/axios-instance";
import type { DataEnvelope, Paginated } from "@/lib/api/types";

export type AgreementSpaceLine = { id: string; rentAmount: string; fromDate: string; toDate: string | null; isActive: boolean; space: { id: string; code: string; type: string; status: string } };
export type Agreement = { id: string; number: string; status: string; startDate: string; endDate: string | null; billingDay: number; securityDeposit: string; monthlyRent: string; property: { id: string; name: string }; renter: { id: string; fullName: string; phone: string }; spaces: AgreementSpaceLine[]; version: number; createdAt: string };

export async function listAgreements(params: { page?: number; pageSize?: number; status?: string }) {
  const response = await apiClient.get<Paginated<Agreement>>("/agreements", { params });
  return response.data;
}

export async function bookAgreement(input: { renterId: string; spaces: Array<{ spaceId: string; rentAmount: number }>; startDate: string; billingDay: number; dueDays: number; securityDeposit: number; notes?: string | null }) {
  const response = await apiClient.post<DataEnvelope<Agreement>>("/agreements/book", input);
  return response.data.data;
}
