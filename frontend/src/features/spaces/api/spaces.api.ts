import { cleanParams } from "@/hooks/use-list-params";
import { apiClient } from "@/lib/api/axios-instance";
import type { DataEnvelope, ListParams, Money, Paginated } from "@/lib/api/types";

// Backend: modules/spaces (spaces.service.ts, space-status.ts)

export const SPACE_TYPES = ["FLAT", "SHOP", "PARKING", "ROOM", "SEAT", "OTHER"] as const;
export type SpaceType = (typeof SPACE_TYPES)[number];
export type SpaceStatus = "VACANT" | "OCCUPIED" | "RESERVED" | "MAINTENANCE";
export type SpaceAction = "reserve" | "release" | "start_maintenance" | "end_maintenance";

export const SPACE_TYPE_LABEL: Record<SpaceType, string> = {
  FLAT: "ফ্ল্যাট",
  SHOP: "দোকান",
  PARKING: "পার্কিং",
  ROOM: "রুম",
  SEAT: "সিট",
  OTHER: "অন্যান্য",
};
export const spaceLabel = (space: Pick<Space, "type" | "spaceTypeTemplate"> & Partial<Pick<Space, "attributes">>) =>
  (space.type === "OTHER" && typeof space.attributes?.spaceName === "string" ? space.attributes.spaceName : null) || space.spaceTypeTemplate?.nameBn || SPACE_TYPE_LABEL[space.type];

/** backend এর SPACE_TRANSITIONS এর manual অংশ: কোন status থেকে কোন বোতাম দেখাবে */
export const SPACE_ACTIONS: Record<SpaceAction, { from: SpaceStatus[]; label: string; confirm: string }> = {
  reserve: { from: ["VACANT"], label: "রিজার্ভ করুন", confirm: "ইউনিটটি রিজার্ভ হবে; চুক্তি না হওয়া পর্যন্ত অন্য কাউকে দেওয়া যাবে না।" },
  release: { from: ["RESERVED"], label: "রিজার্ভ তুলে নিন", confirm: "ইউনিটটি আবার খালি হিসেবে দেখাবে।" },
  start_maintenance: { from: ["VACANT", "RESERVED"], label: "মেইনটেন্যান্সে দিন", confirm: "মেইনটেন্যান্স চলাকালে ইউনিটে নতুন চুক্তি করা যাবে না।" },
  end_maintenance: { from: ["MAINTENANCE"], label: "মেইনটেন্যান্স শেষ", confirm: "ইউনিটটি আবার খালি হিসেবে দেখাবে।" },
};

export type Space = {
  id: string;
  propertyId: string;
  buildingId: string | null;
  floorId: string | null;
  spaceTypeTemplateId: string | null;
  code: string;
  type: SpaceType;
  status: SpaceStatus;
  areaSqft: string | null;
  defaultRent: Money;
  defaultServiceCharge: Money;
  attributes: Record<string, string | number | boolean | null>;
  isArchived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  property: { name: string; isArchived: boolean };
  building: { name: string } | null;
  floor: { level: number; label: string | null } | null;
  spaceTypeTemplate?: { id: string; code: string; nameBn: string; nameEn: string } | null;
};

export type SpaceTypeTemplate = { id: string; code: string; type: SpaceType; nameBn: string; nameEn: string; defaultRent: Money; defaultServiceCharge: Money; isSystem: boolean; isActive: boolean };

export async function listSpaceTypeTemplates() {
  const response = await apiClient.get<DataEnvelope<SpaceTypeTemplate[]>>("/space-types");
  return response.data.data;
}
export async function createSpaceTypeTemplate(input: Pick<SpaceTypeTemplate, "code" | "type" | "nameBn" | "nameEn"> & { defaultRent?: number; defaultServiceCharge?: number }) {
  const response = await apiClient.post<DataEnvelope<SpaceTypeTemplate>>("/space-types", input);
  return response.data.data;
}
export async function updateSpaceTypeTemplate(id: string, input: Partial<Pick<SpaceTypeTemplate, "nameBn" | "nameEn" | "isActive">> & { defaultRent?: number; defaultServiceCharge?: number }) {
  const response = await apiClient.patch<DataEnvelope<SpaceTypeTemplate>>(`/space-types/${id}`, input);
  return response.data.data;
}

export async function bulkCreateSpaces(input: { propertyId: string; buildingId: string; entries: Array<{ spaceTypeTemplateId: string; floorId: string | null; codePrefix: string; count: number; startNumber: number; padding: number; suffixMode?: "number" | "letter"; areaSqft?: number | null; defaultRent?: number; defaultServiceCharge?: number; shopName?: string; spaceName?: string }> }) {
  const response = await apiClient.post<DataEnvelope<{ created: number; spaces: Space[] }>>("/spaces/bulk", input);
  return response.data.data;
}

export type SpaceInput = {
  code: string;
  type: SpaceType;
  spaceTypeTemplateId: string | null;
  buildingId: string | null;
  floorId: string | null;
  areaSqft: number | null;
  defaultRent: number;
  defaultServiceCharge: number;
  attributes?: Record<string, string | number | boolean | null>;
};

export async function listSpaces(params: ListParams) {
  const res = await apiClient.get<Paginated<Space>>("/spaces", { params: cleanParams(params) });
  return res.data;
}

export async function createSpace(input: SpaceInput & { propertyId: string }) {
  const res = await apiClient.post<DataEnvelope<Space>>("/spaces", input);
  return res.data.data;
}

/** version: optimistic lock — মাঝে কেউ বদলালে 409 ERR_SPACE_VERSION_CONFLICT */
export async function updateSpace(id: string, input: Partial<SpaceInput> & { version: number }) {
  const res = await apiClient.patch<DataEnvelope<Space>>(`/spaces/${id}`, input);
  return res.data.data;
}

export async function changeSpaceStatus(id: string, action: SpaceAction, note?: string) {
  const res = await apiClient.post<DataEnvelope<Space>>(`/spaces/${id}/status`, { action, ...(note ? { note } : {}) });
  return res.data.data;
}

export async function archiveSpace(id: string) {
  const res = await apiClient.post<DataEnvelope<Space>>(`/spaces/${id}/archive`);
  return res.data.data;
}

export async function restoreSpace(id: string) {
  const res = await apiClient.post<DataEnvelope<Space>>(`/spaces/${id}/restore`);
  return res.data.data;
}

export async function deleteSpace(id: string) {
  await apiClient.delete(`/spaces/${id}`);
}

/** "নিচতলা", "৩ তলা", "বেসমেন্ট ১"; label থাকলে সেটাই */
export function floorName(floor: { level: number; label: string | null } | null | undefined) {
  if (!floor) return null;
  if (floor.label) return floor.label;
  const n = new Intl.NumberFormat("bn-BD").format(Math.abs(floor.level));
  if (floor.level === 0) return "নিচতলা";
  return floor.level < 0 ? `বেসমেন্ট ${n}` : `${n} তলা`;
}
