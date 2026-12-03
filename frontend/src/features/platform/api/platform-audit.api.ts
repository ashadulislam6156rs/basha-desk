import { apiClient } from "@/lib/api/axios-instance";
import type { PageMeta } from "@/lib/api/types";

export type PlatformAuditLog = {
  id: string;
  platformUserId: string | null;
  action: string;
  tenantId: string | null;
  entityType: string | null;
  entityId: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  requestId: string | null;
  createdAt: string;
  platformUser: null | { id: string; name: string; email: string };
};

export type PlatformAuditFilters = { search?: string; action?: string; entityType?: string; from?: string; to?: string; page?: number; pageSize?: number; sort?: string; order?: "asc" | "desc" };

export async function listPlatformAuditLogs(params: PlatformAuditFilters) {
  const response = await apiClient.get<{ data: PlatformAuditLog[]; meta: PageMeta }>("/platform/audit-logs", { params });
  return response.data;
}
