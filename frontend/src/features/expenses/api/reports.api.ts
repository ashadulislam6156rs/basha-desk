import { apiClient } from "@/lib/api/axios-instance";

export type ReportName = "summary" | "rent-roll" | "dues" | "collection" | "occupancy" | "profit-loss";
export type ReportFilter = { propertyId?: string; from?: string; to?: string };
export async function getReport(name: ReportName, filter: ReportFilter) { const r = await apiClient.get<{ data: Record<string, unknown> }>(`/reports/${name}`, { params: filter }); return r.data.data; }
export async function downloadReportCsv(name: ReportName, filter: ReportFilter) { const r = await apiClient.get<Blob>(`/reports/${name}`, { params: { ...filter, format: "csv" }, responseType: "blob" }); const url = URL.createObjectURL(r.data); const a = document.createElement("a"); a.href = url; a.download = `basha-desk-${name}.csv`; a.click(); URL.revokeObjectURL(url); }
