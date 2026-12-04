"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Play, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/common/data-table";
import { FormField, NativeSelect } from "@/components/common/form-field";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listPlatformJobRuns, retryPlatformJob, startPlatformJob, type PlatformJobName, type PlatformJobRun } from "../api/platform-ops.api";

const queryKey = ["platform", "ops", "jobs"];
const labels: Record<PlatformJobName, string> = {
  "subscription-lifecycle": "Subscription lifecycle",
  "generate-monthly-invoices": "Generate monthly invoices",
  "mark-overdue": "Mark overdue invoices",
  "rotate-nid-keys": "Rotate NID encryption keys",
};
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "Job operation failed. Try again.";
const duration = (run: PlatformJobRun) => run.completedAt ? `${Math.max(0, Math.round((new Date(run.completedAt).getTime() - new Date(run.startedAt).getTime()) / 1000))}s` : "Running";

export function PlatformOpsPanel() {
  const client = useQueryClient();
  const [jobName, setJobName] = useState<PlatformJobName>("subscription-lifecycle");
  const [status, setStatus] = useState<"ALL" | PlatformJobRun["status"]>("ALL");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("startedAt");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [selected, setSelected] = useState<PlatformJobRun | null>(null);
  const query = useQuery({ queryKey: [...queryKey, { status, page, sort, order }], queryFn: () => listPlatformJobRuns({ ...(status === "ALL" ? {} : { status }), page, pageSize: 25, sort, order }), refetchInterval: (query) => query.state.data?.data.some((run) => run.status === "RUNNING") ? 3000 : false });
  const refresh = async () => { await client.invalidateQueries({ queryKey }); };
  const runMutation = useMutation({ mutationFn: startPlatformJob, onSuccess: async () => { toast.success("Job run শুরু হয়েছে"); await refresh(); }, onError: (error) => toast.error("Job শুরু হয়নি", { description: errorText(error) }) });
  const retryMutation = useMutation({ mutationFn: retryPlatformJob, onSuccess: async () => { toast.success("Failed job retry শুরু হয়েছে"); setSelected(null); await refresh(); }, onError: (error) => toast.error("Job retry হয়নি", { description: errorText(error) }) });
  const retryable = query.data?.retryableJobs ?? [];
  const columns = useMemo<Column<PlatformJobRun>[]>(() => [
    { key: "jobName", header: "Job", sortKey: "jobName", cell: (run) => <span className="font-medium">{labels[run.jobName] ?? run.jobName}</span> },
    { key: "status", header: "Status", cell: (run) => <Badge variant={run.status === "FAILED" ? "destructive" : run.status === "SUCCEEDED" ? "secondary" : "outline"}>{run.status}</Badge> },
    { key: "trigger", header: "Started by", cell: (run) => <span className="text-sm">{run.requestedBy?.name ?? run.trigger}{run.requestedBy ? <span className="block text-xs text-muted-foreground">{run.requestedBy.email}</span> : null}</span> },
    { key: "startedAt", header: "Started", sortKey: "startedAt", cell: (run) => <span className="whitespace-nowrap text-xs">{formatDateTime(run.startedAt, "en")}</span> },
    { key: "duration", header: "Duration", cell: (run) => <span className="tabular-nums">{duration(run)}</span> },
    { key: "actions", header: "Actions", align: "right", cell: (run) => <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setSelected(run)}>Details</Button>{run.status === "FAILED" && retryable.includes(run.jobName) ? <Button size="sm" onClick={() => retryMutation.mutate(run.id)} disabled={retryMutation.isPending}><RotateCcw /> Retry</Button> : null}</div> },
  ], [retryMutation, retryable]);
  const running = query.data?.data.filter((run) => run.status === "RUNNING").length ?? 0;
  const failed = query.data?.meta.total ?? 0;
  return <div className="space-y-5">
    <section className="grid gap-4 sm:grid-cols-2"><Card><CardContent className="flex items-center gap-4 p-5"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Activity className="size-5" /></span><div><p className="text-sm text-muted-foreground">Running now</p><p className="text-2xl font-semibold tabular-nums">{running}</p></div></CardContent></Card><Card><CardContent className="flex items-center gap-4 p-5"><span className="grid size-10 place-items-center rounded-xl bg-status-danger-bg text-status-danger-fg"><RotateCcw className="size-5" /></span><div><p className="text-sm text-muted-foreground">Matching job runs</p><p className="text-2xl font-semibold tabular-nums">{failed}</p></div></CardContent></Card></section>
    <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Job runs</CardTitle><CardDescription className="mt-1">Only idempotent subscription and invoice jobs can be started or retried here. NID key rotation requires its dedicated maintenance procedure.</CardDescription></div><div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"><NativeSelect value={jobName} onChange={(event) => setJobName(event.target.value as PlatformJobName)} aria-label="Select job to run">{retryable.map((name) => <option key={name} value={name}>{labels[name]}</option>)}</NativeSelect><Button onClick={() => runMutation.mutate(jobName)} disabled={runMutation.isPending || retryable.length === 0}><Play /> {runMutation.isPending ? "Starting…" : "Run now"}</Button></div></CardHeader><CardContent className="grid gap-3 pt-4 sm:grid-cols-[12rem_auto]"><FormField id="ops-status" label="Filter by status"><NativeSelect id="ops-status" value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }}><option value="ALL">All runs</option><option value="RUNNING">Running</option><option value="SUCCEEDED">Succeeded</option><option value="FAILED">Failed</option></NativeSelect></FormField><p className="self-end pb-2 text-xs text-muted-foreground">Retry creates a new run linked to the failed attempt. The original run remains in history.</p></CardContent></Card>
    <DataTable columns={columns} rows={query.data?.data} rowKey={(run) => run.id} isLoading={query.isLoading} error={query.error} onRetry={() => { void query.refetch(); }} meta={query.data?.meta} onPageChange={setPage} sort={sort} order={order} onSort={(next) => { setPage(1); setOrder(sort === next && order === "desc" ? "asc" : "desc"); setSort(next); }} mobileTitle={(run) => labels[run.jobName] ?? run.jobName} empty={<div className="px-6 py-12 text-center"><p className="font-medium">কোনো job run নেই</p><p className="mt-1 text-sm text-muted-foreground">Scheduled বা manual run হলে এখানে দেখা যাবে।</p></div>} />
    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{selected ? labels[selected.jobName] ?? selected.jobName : "Job run"} details</DialogTitle><DialogDescription>{selected ? `${selected.status} · ${selected.id}` : ""}</DialogDescription></DialogHeader>{selected ? <div className="space-y-4"><dl className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Trigger</dt><dd className="mt-1 text-sm">{selected.requestedBy?.email ?? selected.trigger}</dd></div><div><dt className="text-xs text-muted-foreground">Started</dt><dd className="mt-1 text-sm">{formatDateTime(selected.startedAt, "en")}</dd></div><div><dt className="text-xs text-muted-foreground">Completed</dt><dd className="mt-1 text-sm">{formatDateTime(selected.completedAt, "en")}</dd></div><div><dt className="text-xs text-muted-foreground">Retried from</dt><dd className="mt-1 break-all font-mono text-xs">{selected.retryOfId ?? "—"}</dd></div></dl>{selected.error ? <section><h3 className="mb-2 text-sm font-semibold text-destructive">Error</h3><pre className="max-h-72 overflow-auto rounded-xl border border-border bg-muted/30 p-3 font-mono text-xs">{selected.error}</pre></section> : null}<section><h3 className="mb-2 text-sm font-semibold">Result</h3><pre className="max-h-96 overflow-auto rounded-xl border border-border bg-muted/30 p-3 font-mono text-xs">{selected.result == null ? "No result recorded yet" : JSON.stringify(selected.result, null, 2)}</pre></section></div> : null}</DialogContent></Dialog>
  </div>;
}
