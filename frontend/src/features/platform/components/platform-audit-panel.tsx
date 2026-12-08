"use client";

import { useQuery } from "@tanstack/react-query";
import { Clock3, FileSearch, Filter, RotateCcw, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/common/data-table";
import { listPlatformAuditLogs, type PlatformAuditFilters, type PlatformAuditLog } from "../api/platform-audit.api";

const queryBase = ["platform", "audit-log"] as const;
const formatDate = (value: string) => new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const actionLabel = (value: string) => value.split(".").map((part) => part.replaceAll("_", " ")).join(" · ");
const errorLabel = (error: unknown) => error instanceof ApiError ? error.message : "অডিট রেকর্ড লোড করা যায়নি। আবার চেষ্টা করুন।";
const jsonText = (value: unknown) => value == null ? "কোনো পরিবর্তন রেকর্ড নেই" : JSON.stringify(value, null, 2);

export function PlatformAuditPanel() {
  const [draftSearch, setDraftSearch] = useState("");
  const [filterFormKey, setFilterFormKey] = useState(0);
  const [filters, setFilters] = useState<PlatformAuditFilters>({ page: 1, pageSize: 25, sort: "createdAt", order: "desc" });
  const [selectedLog, setSelectedLog] = useState<PlatformAuditLog | null>(null);
  const query = useQuery({ queryKey: [...queryBase, filters], queryFn: () => listPlatformAuditLogs(filters) });

  const columns = useMemo<Column<PlatformAuditLog>[]>(() => [
    { key: "createdAt", header: "তারিখ ও সময়", sortKey: "createdAt", cell: (log) => <span className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(log.createdAt)}</span> },
    { key: "actor", header: "সম্পাদনকারী", cell: (log) => <span className="block min-w-36"><span className="block font-medium">{log.platformUser?.name ?? "সিস্টেম"}</span><span className="block text-xs text-muted-foreground">{log.platformUser?.email ?? "স্বয়ংক্রিয় ঘটনা"}</span></span> },
    { key: "action", header: "কাজ", sortKey: "action", cell: (log) => <span className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">{actionLabel(log.action)}</span> },
    { key: "entity", header: "রেকর্ড", sortKey: "entityType", cell: (log) => <span className="block min-w-32"><span className="block font-medium">{log.entityType ? actionLabel(log.entityType) : "—"}</span><span className="block max-w-44 truncate font-mono text-[11px] text-muted-foreground">{log.entityId ?? "—"}</span></span> },
    { key: "ip", header: "আইপি ঠিকানা", cell: (log) => <span className="font-mono text-xs text-muted-foreground">{log.ip ?? "—"}</span> },
    { key: "details", header: "বিবরণ", align: "right", cell: (log) => <Button type="button" size="sm" variant="outline" onClick={() => setSelectedLog(log)}><FileSearch /> দেখুন</Button> },
  ], []);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const search = draftSearch.trim();
    const action = String(form.get("action") ?? "").trim();
    const entityType = String(form.get("entityType") ?? "").trim();
    const from = String(form.get("from") ?? "");
    const to = String(form.get("to") ?? "");
    setFilters((current) => ({ ...current, page: 1, search: search || undefined, action: action || undefined, entityType: entityType || undefined, from: from || undefined, to: to || undefined }));
  }

  function clearFilters() {
    setDraftSearch("");
    setFilterFormKey((current) => current + 1);
    setFilters({ page: 1, pageSize: 25, sort: "createdAt", order: "desc" });
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-5 rounded-2xl bg-primary p-6 text-primary-foreground sm:flex-row sm:items-center sm:p-8">
        <div><p className="text-xs font-semibold tracking-[0.15em] text-primary-foreground/70">প্ল্যাটফর্ম কার্যক্রম</p><h1 className="mt-2 font-brand text-3xl">অডিট লগ</h1><p className="mt-2 max-w-2xl text-sm text-primary-foreground/80">সম্পাদনকারী, লক্ষ্য ও অনুরোধের তথ্যসহ প্রশাসনিক পরিবর্তন ও প্ল্যাটফর্মের ঘটনা দেখুন।</p></div>
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-background/15"><ShieldCheck className="size-6" aria-hidden="true" /></span>
      </section>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(15rem,0.55fr)]">
        <Card className="gap-0"><CardContent className="flex items-center gap-4 p-5"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><FileSearch className="size-5" /></span><div><p className="text-sm text-muted-foreground">মিলে যাওয়া রেকর্ড</p><p className="text-2xl font-semibold tabular-nums">{query.data?.meta.total ?? "—"}</p></div></CardContent></Card>
        <Card className="gap-0"><CardContent className="flex items-center gap-4 p-5"><span className="grid size-10 place-items-center rounded-xl bg-accent/25 text-foreground"><Clock3 className="size-5" /></span><div><p className="text-sm text-muted-foreground">অডিট ধারা</p><p className="text-sm font-semibold">প্ল্যাটফর্মের কার্যক্রমের ইতিহাস</p></div></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="border-b"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-lg bg-secondary text-secondary-foreground"><Filter className="size-4" /></span><div><CardTitle>কার্যক্রম ফিল্টার</CardTitle><CardDescription className="mt-1">সম্পাদনকারী, কাজ, রেকর্ড আইডি, আইপি ঠিকানা ও অনুরোধ আইডি দিয়ে খুঁজুন।</CardDescription></div></div></CardHeader>
        <CardContent className="pt-4">
          <form key={filterFormKey} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6" onSubmit={applyFilters}>
            <div className="relative sm:col-span-2 xl:col-span-2"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input className="h-9 pl-9" aria-label="অডিট রেকর্ড খুঁজুন" placeholder="কার্যক্রম খুঁজুন" value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} /></div>
            <Input name="action" className="h-9" aria-label="কাজ অনুযায়ী ফিল্টার" placeholder="কাজের নাম…" defaultValue={filters.action ?? ""} />
            <Input name="entityType" className="h-9" aria-label="রেকর্ডের ধরন অনুযায়ী ফিল্টার" placeholder="রেকর্ডের ধরন" defaultValue={filters.entityType ?? ""} />
            <Input name="from" className="h-9" type="date" aria-label="শুরুর তারিখ" defaultValue={filters.from ?? ""} />
            <Input name="to" className="h-9" type="date" aria-label="শেষ তারিখ" defaultValue={filters.to ?? ""} />
            <div className="flex gap-2 sm:col-span-2 xl:col-span-6"><Button type="submit"><Search /> ফিল্টার প্রয়োগ করুন</Button><Button type="button" variant="outline" onClick={clearFilters}><RotateCcw /> মুছে ফেলুন</Button></div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b"><CardTitle>প্ল্যাটফর্মের ঘটনা</CardTitle><CardDescription className="mt-1">নতুন ঘটনা আগে দেখানো হয়। রেকর্ড নির্বাচন করে তার পরিবর্তন দেখুন।</CardDescription></CardHeader>
        <CardContent className="p-0"><DataTable
          columns={columns}
          rows={query.data?.data}
          rowKey={(log) => log.id}
          isLoading={query.isLoading}
          error={query.error}
          onRetry={() => { void query.refetch(); }}
          meta={query.data?.meta}
          onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          sort={filters.sort}
          order={filters.order}
          onSort={(sort) => setFilters((current) => ({ ...current, page: 1, sort, order: current.sort === sort && current.order === "desc" ? "asc" : "desc" }))}
          empty={<div className="px-6 py-12 text-center"><FileSearch className="mx-auto size-8 text-muted-foreground/60" /><p className="mt-3 font-medium">কোনো অডিট ঘটনা পাওয়া যায়নি</p><p className="mt-1 text-sm text-muted-foreground">আরও বিস্তৃত অনুসন্ধান করুন বা ফিল্টার মুছে ফেলুন।</p></div>}
          mobileTitle={(log) => actionLabel(log.action)}
        /></CardContent>
      </Card>

      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => { if (!open) setSelectedLog(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>অডিট ঘটনার বিবরণ</DialogTitle><DialogDescription>{selectedLog ? `${actionLabel(selectedLog.action)} · ${formatDate(selectedLog.createdAt)}` : ""}</DialogDescription></DialogHeader>{selectedLog ? <div className="space-y-5">
        <dl className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">সম্পাদনকারী</dt><dd className="mt-1 text-sm font-medium">{selectedLog.platformUser?.name ?? "সিস্টেম"}</dd><dd className="text-xs text-muted-foreground">{selectedLog.platformUser?.email ?? "স্বয়ংক্রিয় ঘটনা"}</dd></div><div><dt className="text-xs text-muted-foreground">লক্ষ্য</dt><dd className="mt-1 text-sm font-medium">{selectedLog.entityType ?? "অজানা রেকর্ড"}</dd><dd className="break-all font-mono text-xs text-muted-foreground">{selectedLog.entityId ?? "রেকর্ড আইডি নেই"}</dd></div><div><dt className="text-xs text-muted-foreground">টেন্যান্ট আইডি</dt><dd className="mt-1 break-all font-mono text-xs">{selectedLog.tenantId ?? "প্ল্যাটফর্ম-ব্যাপী ঘটনা"}</dd></div><div><dt className="text-xs text-muted-foreground">আইপি ঠিকানা</dt><dd className="mt-1 font-mono text-sm">{selectedLog.ip ?? "রেকর্ড করা হয়নি"}</dd></div><div><dt className="text-xs text-muted-foreground">অনুরোধ আইডি</dt><dd className="mt-1 break-all font-mono text-xs">{selectedLog.requestId ?? "রেকর্ড করা হয়নি"}</dd></div><div className="sm:col-span-2"><dt className="text-xs text-muted-foreground">ঘটনা আইডি</dt><dd className="mt-1 break-all font-mono text-xs">{selectedLog.id}</dd></div></dl>
        <div className="grid gap-4 md:grid-cols-2"><section className="min-w-0"><h3 className="mb-2 text-sm font-semibold">আগে</h3><pre className="max-h-72 overflow-auto rounded-xl border border-border bg-muted/30 p-3 font-mono text-xs leading-relaxed">{jsonText(selectedLog.before)}</pre></section><section className="min-w-0"><h3 className="mb-2 text-sm font-semibold">পরে</h3><pre className="max-h-72 overflow-auto rounded-xl border border-border bg-muted/30 p-3 font-mono text-xs leading-relaxed">{jsonText(selectedLog.after)}</pre></section></div>
      </div> : null}</DialogContent></Dialog>
    </div>
  );
}
