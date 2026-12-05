import { cleanParams } from "@/hooks/use-list-params";
import { apiClient } from "@/lib/api/axios-instance";
import type { DataEnvelope, ListParams, Paginated } from "@/lib/api/types";

export type Renter = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  nidLast4: string | null;
  addressPermanent: string | null;
  occupation: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  notes: string | null;
  creditBalance: string;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
  activeSpaces?: Array<{ id: string; code: string; property: { id: string; name: string } }>;
  outstanding?: string;
};

export type RenterInput = Pick<Renter, "fullName" | "phone"> & Partial<Pick<Renter, "email" | "nidLast4" | "addressPermanent" | "occupation" | "emergencyName" | "emergencyPhone" | "notes">> & { nid?: string | null };
export type RenterDocument = { id: string; kind: string; createdAt: string; document: { id: string; originalName: string; mimeType: string; sizeBytes: string; createdAt: string } };

export async function listRenters(params: ListParams & { occupancy?: "all" | "active" | "none" }) {
  const response = await apiClient.get<Paginated<Renter>>("/renters", { params: cleanParams(params) });
  return response.data;
}

export async function getRenter(id: string) {
  const response = await apiClient.get<DataEnvelope<Renter & { agreements: Array<{ id: string; number: string; status: string; startDate: string; endDate: string | null; property: { id: string; name: string }; spaces: Array<{ id: string; code: string }> }> }>>(`/renters/${id}`);
  return response.data.data;
}

export async function createRenter(input: RenterInput) {
  const response = await apiClient.post<DataEnvelope<Renter>>("/renters", input);
  return response.data.data;
}

export async function updateRenter(id: string, input: Partial<RenterInput>) {
  const response = await apiClient.patch<DataEnvelope<Renter>>(`/renters/${id}`, input);
  return response.data.data;
}

export async function deleteRenter(id: string) {
  await apiClient.delete(`/renters/${id}`);
}

export async function revealRenterNid(id: string) {
  const response = await apiClient.post<DataEnvelope<{ nid: string }>>(`/renters/${id}/nid`);
  return response.data.data.nid;
}

export async function listRenterDocuments(id: string) {
  const response = await apiClient.get<DataEnvelope<RenterDocument[]>>(`/renters/${id}/documents`);
  return response.data.data;
}

export async function uploadRenterDocument(id: string, file: File, kind: string) {
  const response = await apiClient.post<DataEnvelope<RenterDocument>>(`/renters/${id}/documents`, file, {
    headers: { "Content-Type": "application/octet-stream", "X-Document-Name": encodeURIComponent(file.name), "X-Document-Mime": file.type, "X-Document-Kind": kind },
    timeout: 60_000,
  });
  return response.data.data;
}

export async function downloadRenterDocument(renterId: string, documentId: string, name: string) {
  const response = await apiClient.get<Blob>(`/renters/${renterId}/documents/${documentId}/download`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a"); link.href = url; link.download = name; link.click();
  URL.revokeObjectURL(url);
}

export async function getRenterDocumentBlob(renterId: string, documentId: string) {
  const response = await apiClient.get<Blob>(`/renters/${renterId}/documents/${documentId}/download`, { responseType: "blob" });
  return response.data;
}

export async function deleteRenterDocument(renterId: string, documentId: string) {
  await apiClient.delete(`/renters/${renterId}/documents/${documentId}`);
}
