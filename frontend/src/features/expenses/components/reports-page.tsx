"use client";

import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { listProperties } from "@/features/properties/api/properties.api";
import { useT } from "@/lib/ui-language";
import { downloadReportCsv, getReport, type ReportName } from "../api/reports.api";
import { useState } from "react";

const reports: Array<{ id: ReportName; bn: string; en: string }> = [
  { id: "summary", bn: "সারসংক্ষেপ", en: "Summary" }, { id: "rent-roll", bn: "ভাড়া তালিকা", en: "Rent roll" },
  { id: "dues", bn: "বকেয়া ও মেয়াদ", en: "Dues and aging" }, { id: "collection", bn: "আদায়", en: "Collections" },
  { id: "occupancy", bn: "দখল ও খালি", en: "Occupancy" }, { id: "profit-loss", bn: "আয়-ব্যয়", en: "Profit & loss" },
];
const labels: Record<string, [string, string]> = {
  month: ["মাস", "Month"], property: ["সম্পত্তি", "Property"], agreement: ["চুক্তি", "Agreement"], renter: ["ভাড়াটিয়া", "Renter"], phone: ["ফোন", "Phone"],
  spaces: ["জায়গা", "Spaces"], status: ["অবস্থা", "Status"], monthlyRent: ["মাসিক ভাড়া", "Monthly rent"], outstanding: ["বকেয়া", "Outstanding"],
  current: ["চলতি", "Current"], d1_30: ["১–৩০ দিন", "1–30 days"], d31_60: ["৩১–৬০ দিন", "31–60 days"], d61_90: ["৬১–৯০ দিন", "61–90 days"], d90plus: ["৯০ দিনের বেশি", "90+ days"],
  total: ["মোট", "Total"], invoices: ["ইনভয়েস", "Invoices"], invoiced: ["বিল", "Invoiced"], collected: ["আদায়", "Collected"], collectionRate: ["আদায়ের হার (%)", "Collection rate (%)"],
  occupied: ["ভাড়া দেওয়া", "Occupied"], vacant: ["খালি", "Vacant"], reserved: ["সংরক্ষিত", "Reserved"], maintenance: ["মেরামতে", "Maintenance"], totalIncome: ["মোট আয়", "Total income"], totalExpense: ["মোট ব্যয়", "Total expense"], netProfit: ["নিট লাভ", "Net profit"],
};
function reportRows(data: Record<string, unknown>) {
  if (Array.isArray(data.rows)) return data.rows as Array<Record<string, unknown>>;
  if (Array.isArray(data.income) || Array.isArray(data.expense)) return ([...((data.income as Array<Record<string, unknown>> | undefined) ?? []).map((x) => ({ বিভাগ: "আয়", ...x })), ...((data.expense as Array<Record<string, unknown>> | undefined) ?? []).map((x) => ({ বিভাগ: "ব্যয়", ...x }))] as Array<Record<string, unknown>>);
  const output: Array<Record<string, unknown>> = [];
  const visit = (value: unknown, prefix = "") => { if (value && typeof value === "object" && !Array.isArray(value)) { for (const [k, v] of Object.entries(value)) visit(v, prefix ? `${prefix}.${k}` : k); } else if (value !== undefined && value !== null) output.push({ metric: prefix, value }); };
  visit(data); return output;
}

export function ReportsPage() {
  const { t } = useT(); const { can } = useWorkspace();
  const [report, setReport] = useState<ReportName>("summary"); const [propertyId, setPropertyId] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [exporting, setExporting] = useState(false);
  const properties = useQuery({ queryKey: ["properties", "report-options"], queryFn: () => listProperties({ pageSize: 100, sort: "name", order: "asc", status: "active" }), enabled: can("property.view") });
  const filter = { ...(propertyId ? { propertyId } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) };
  const query = useQuery({ queryKey: ["reports", report, filter], queryFn: () => getReport(report, filter) });
  const rows = query.data ? reportRows(query.data) : [];
  const columns = rows.length ? Object.keys(rows[0]) : [];
  async function exportCsv() { setExporting(true); try { await downloadReportCsv(report, filter); } catch { toast.error(t("রিপোর্ট ডাউনলোড হয়নি", "Could not download report")); } finally { setExporting(false); } }
  return <div className="space-y-4"><PageHeader title={t("রিপোর্ট", "Reports")} description={t("আদায়, বকেয়া, দখল এবং আয়-ব্যয়ের সারসংক্ষেপ দেখুন।", "Review collections, dues, occupancy and financial performance.")} actions={can("report.export") ? <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting || query.isLoading}><Download />{exporting ? t("তৈরি হচ্ছে…", "Preparing…") : t("CSV ডাউনলোড", "Download CSV")}</Button> : null} />
    <section className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"><label className="space-y-1 text-sm">{t("রিপোর্ট", "Report")}<select className="h-9 w-full rounded-lg border bg-background px-2" value={report} onChange={(event) => setReport(event.target.value as ReportName)}>{reports.map((item) => <option key={item.id} value={item.id}>{t(item.bn, item.en)}</option>)}</select></label>{can("property.view") ? <label className="space-y-1 text-sm">{t("সম্পত্তি", "Property")}<select className="h-9 w-full rounded-lg border bg-background px-2" value={propertyId} onChange={(event) => setPropertyId(event.target.value)}><option value="">{t("সব সম্পত্তি", "All properties")}</option>{properties.data?.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label> : null}<label className="space-y-1 text-sm">{t("শুরু", "From")}<input type="date" className="h-9 w-full rounded-lg border bg-background px-2" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label className="space-y-1 text-sm">{t("শেষ", "To")}<input type="date" className="h-9 w-full rounded-lg border bg-background px-2" value={to} onChange={(event) => setTo(event.target.value)} /></label></section>
    {query.isLoading ? <p className="py-12 text-center text-sm text-muted-foreground">{t("রিপোর্ট আসছে…", "Loading report…")}</p> : query.isError ? <div role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">{t("রিপোর্ট আনা যায়নি। নির্বাচিত সম্পত্তি ও সময়সীমা পরীক্ষা করুন।", "Could not load report. Check the selected property and date range.")}</div> : <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full min-w-[40rem] text-left text-sm"><thead><tr className="border-b bg-muted/50">{columns.map((column) => <th key={column} className="px-3 py-2 font-medium">{labels[column]?.[0] ?? column}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-b last:border-0">{columns.map((column) => { const value = row[column]; return <td key={column} className="px-3 py-2">{typeof value === "string" && /^-?\d+\.\d{2}$/.test(value) ? <Money value={value} /> : value instanceof Date ? value.toLocaleDateString("bn-BD") : String(value ?? "—")}</td>; })}</tr>)}{!rows.length ? <tr><td colSpan={Math.max(columns.length, 1)} className="py-10 text-center text-muted-foreground">{t("এই রিপোর্টে দেখানোর মতো তথ্য নেই।", "No data is available for this report.")}</td></tr> : null}</tbody></table></div>}
  </div>;
}
