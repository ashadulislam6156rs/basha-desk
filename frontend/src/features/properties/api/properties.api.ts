import { cleanParams } from "@/hooks/use-list-params";
import { apiClient } from "@/lib/api/axios-instance";
import type { DataEnvelope, ListParams, Paginated } from "@/lib/api/types";

// Backend: modules/properties (properties.service.ts, buildings.service.ts)

export type SpaceCounts = {
  total: number;
  VACANT: number;
  OCCUPIED: number;
  RESERVED: number;
  MAINTENANCE: number;
};

export type Property = {
  id: string;
  name: string;
  code: string | null;
  portfolioId: string | null;
  division: string | null;
  district: string | null;
  upazila: string | null;
  address: string;
  latitude: string | null;
  longitude: string | null;
  notes: string | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PropertyListItem = Property & { spaceCounts: SpaceCounts };

export type Floor = { id: string; level: number; label: string | null };
export type Building = {
  id: string;
  name: string;
  floorsCount: number | null;
  floorsByBuilding: Floor[];
};
export type PropertyDetail = Property & {
  buildings: Building[];
  spaceCounts: SpaceCounts;
};

/** Create/update এর body; খালি ঘর null (backend এ "সরিয়ে দাও") */
export type PropertyInput = {
  name: string;
  code: string | null;
  address: string;
  division: string | null;
  district: string | null;
  upazila: string | null;
  latitude: number | null;
  longitude: number | null;
  notes: string | null;
};

export async function listProperties(params: ListParams) {
  const res = await apiClient.get<Paginated<PropertyListItem>>("/properties", {
    params: cleanParams(params),
  });
  return res.data;
}

export async function getProperty(id: string) {
  const res = await apiClient.get<DataEnvelope<PropertyDetail>>(
    `/properties/${id}`,
  );
  return res.data.data;
}

export async function createProperty(input: PropertyInput) {
  const res = await apiClient.post<DataEnvelope<PropertyDetail>>(
    "/properties",
    input,
  );
  return res.data.data;
}

export async function updateProperty(
  id: string,
  input: Partial<PropertyInput>,
) {
  const res = await apiClient.patch<DataEnvelope<Property>>(
    `/properties/${id}`,
    input,
  );
  return res.data.data;
}

// জবাবের body দরকার নেই (তালিকা/ডিটেইল invalidate করে নতুন করে আনা হয়)
const done = async (request: Promise<unknown>) => {
  await request;
};

export const archiveProperty = (id: string) =>
  done(apiClient.post(`/properties/${id}/archive`));
export const restoreProperty = (id: string) =>
  done(apiClient.post(`/properties/${id}/restore`));
export const deleteProperty = (id: string) =>
  done(apiClient.delete(`/properties/${id}`));

// ── Building / Floor ──

export const createBuilding = (input: {
  propertyId: string;
  name: string;
  floorsCount: number | null;
  autoCreateFloors: boolean;
}) => done(apiClient.post("/buildings", input));
export const updateBuilding = (
  id: string,
  input: { name: string; floorsCount: number | null },
) => done(apiClient.patch(`/buildings/${id}`, input));
export const deleteBuilding = (id: string) =>
  done(apiClient.delete(`/buildings/${id}`));

export const createFloor = (input: {
  buildingId: string;
  level: number;
  label: string | null;
}) => done(apiClient.post("/floors", input));
export const updateFloor = (
  id: string,
  input: { level: number; label: string | null },
) => done(apiClient.patch(`/floors/${id}`, input));
export const deleteFloor = (id: string) =>
  done(apiClient.delete(`/floors/${id}`));
