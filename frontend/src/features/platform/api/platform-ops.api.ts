import { apiClient } from "@/lib/api/axios-instance";
import type { PageMeta } from "@/lib/api/types";

export type PlatformJobName = "subscription-lifecycle" | "rotate-nid-keys" | "generate-monthly-invoices" | "mark-overdue";
export type PlatformJobRun = {
  id: string; jobName: PlatformJobName; status: "RUNNING" | "SUCCEEDED" | "FAILED"; trigger: string;
  requestedById: string | null; retryOfId: string | null; createdAt: string; startedAt: string; completedAt: string | null;
  result: unknown; error: string | null; requestedBy: null | { id: string; name: string; email: string };
};
export async function listPlatformJobRuns(params: { status?: PlatformJobRun["status"]; page?: number; pageSize?: number; sort?: string; order?: "asc" | "desc" }) {
  const response = await apiClient.get<{ data: PlatformJobRun[]; meta: PageMeta; retryableJobs: PlatformJobName[] }>("/platform/ops/jobs", { params });
  return response.data;
}
export async function startPlatformJob(jobName: PlatformJobName) {
  const response = await apiClient.post<{ run: PlatformJobRun }>("/platform/ops/jobs", { jobName });
  return response.data.run;
}
export async function retryPlatformJob(id: string) {
  const response = await apiClient.post<{ run: PlatformJobRun }>(`/platform/ops/jobs/${id}/retry`);
  return response.data.run;
}
