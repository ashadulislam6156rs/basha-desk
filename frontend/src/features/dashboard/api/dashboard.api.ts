import { apiClient } from "@/lib/api/axios-instance";
import type { Money, Paginated } from "@/lib/api/types";

/** শুধু মোট সংখ্যা দরকার: pageSize=1 দিয়ে meta.total নেওয়া */
async function total(path: string, params: Record<string, string> = {}) {
  const res = await apiClient.get<Paginated<unknown>>(path, { params: { pageSize: 1, ...params } });
  return res.data.meta.total;
}

export async function getSpaceSummary() {
  const [all, vacant, occupied] = await Promise.all([total("/spaces"), total("/spaces", { status: "VACANT" }), total("/spaces", { status: "OCCUPIED" })]);
  return { all, vacant, occupied };
}

export const getPropertyCount = () => total("/properties");
export const getRunningAgreementCount = () => total("/agreements", { status: "running" });

export async function getUnpaidSummary() {
  const res = await apiClient.get<Paginated<unknown> & { totals: { billed: Money; paid: Money; due: Money } }>("/invoices", {
    params: { pageSize: 1, status: "unpaid" },
  });
  const overdue = await total("/invoices", { status: "OVERDUE" });
  return { count: res.data.meta.total, due: res.data.totals.due, overdue };
}
