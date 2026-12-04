import { apiClient } from "@/lib/api/axios-instance";

export type PlatformOverviewData = {
  generatedAt: string;
  tenants: { total: number; byStatus: Record<string, number>; newLast30Days: number; provisioningFailed: number };
  subscriptions: { byStatus: Record<string, number>; expiringNext30Days: number; monthlyRecurringRevenue: Array<{ currency: string; amount: string }> };
  usage: { tenantsCounted: number; properties: number; spaces: number; staffUsers: number; failedTenantCounts: number };
  billing: { invoicesByStatus: Record<string, { count: number; amount: string }>; overdue: { count: number; amount: string }; collectedLast30Days: string };
  planAdoption: Array<{ id: string; code: string; nameEn: string; subscriptions: number }>;
  operations: { failedJobsLast7Days: number; runningJobs: number };
  recentTenants: Array<{ id: string; name: string; slug: string; status: string; createdAt: string; plan: null | { code: string; nameEn: string }; subscriptionStatus: string | null }>;
  recentJobRuns: Array<{ id: string; jobName: string; status: string; trigger: string; startedAt: string; completedAt: string | null; requestedBy: null | { name: string; email: string } }>;
};

export async function getPlatformOverview() {
  const response = await apiClient.get<PlatformOverviewData>("/platform/overview");
  return response.data;
}
