"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy, Plus, Search, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/common/data-table";
import { FormField, NativeSelect } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createSupportGrant, listSupportAgents, listSupportGrants, revokeSupportGrant, type SupportAgent, type SupportGrant, type SupportScope } from "../api/platform-support.api";
import { listPlatformTenants, type PlatformTenant } from "../api/platform-tenants.api";

const listKey = ["platform", "support", "grants"];
const scopeLabels: Record<SupportScope, string> = { metadata: "ওয়ার্কস্পেসের মেটাডেটা", properties: "প্রপার্টি", finance: "আর্থিক তথ্য" };
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।";

export function PlatformSupportPanel() {
  const client = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState<"active" | "expired" | "revoked">("active");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const agents = useQuery({ queryKey: ["platform", "support", "agents"], queryFn: listSupportAgents });
  const query = useQuery({ queryKey: [...listKey, { status, search, page }], queryFn: () => listSupportGrants({ status, search, page, pageSize: 25, sort: "createdAt", order: "desc" }) });
  const revokeMutation = useMutation({ mutationFn: revokeSupportGrant, onSuccess: async () => { toast.success("সাপোর্ট অ্যাক্সেস প্রত্যাহার হয়েছে"); await client.invalidateQueries({ queryKey: listKey }); }, onError: (error) => toast.error("অ্যাক্সেস প্রত্যাহার হয়নি", { description: errorText(error) }) });
  const columns = useMemo<Column<SupportGrant>[]>(() => [
    { key: "workspace", header: "ওয়ার্কস্পেস", cell: (grant) => <span><span className="block font-medium">{grant.tenant.name}</span><span className="text-xs text-muted-foreground">{grant.tenant.slug} · {grant.tenant.status}</span></span> },
    { key: "agent", header: "সাপোর্ট এজেন্ট", cell: (grant) => <span><span className="block font-medium">{grant.agent.name}</span><span className="text-xs text-muted-foreground">{grant.agent.email}</span></span> },
    { key: "scope", header: "পরিধি", cell: (grant) => <span className="flex max-w-56 flex-wrap gap-1">{grant.scope.map((item) => <span key={item} className={`rounded-full px-2 py-0.5 text-[11px] ${item === "finance" ? "bg-status-warning-bg text-status-warning-fg" : "bg-secondary text-secondary-foreground"}`}>{scopeLabels[item]}</span>)}</span> },
    { key: "reason", header: "কারণ", cell: (grant) => <span className="block max-w-52 truncate" title={grant.reason}>{grant.reason}</span> },
    { key: "expiresAt", header: "মেয়াদ শেষ", sortKey: "expiresAt", cell: (grant) => <span className="whitespace-nowrap text-xs">{formatDateTime(grant.expiresAt, "en")}</span> },
    { key: "actions", header: "কার্যক্রম", align: "right", cell: (grant) => status === "active" && !grant.revokedAt ? <Button size="sm" variant="destructive" disabled={revokeMutation.isPending} onClick={() => revokeMutation.mutate(grant.id)}>প্রত্যাহার</Button> : <span className="text-xs text-muted-foreground">{status === "revoked" ? `প্রত্যাহার: ${formatDateTime(grant.revokedAt, "en")}` : "মেয়াদোত্তীর্ণ"}</span> },
  ], [revokeMutation, status]);
  function submitSearch(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }

  return <div className="space-y-5">
    <Card className="border-status-warning-fg/20"><CardContent className="flex items-start gap-3 p-4"><ShieldAlert className="mt-0.5 size-5 shrink-0 text-status-warning-fg" /><p className="text-sm text-muted-foreground">আর্থিক তথ্যের অ্যাক্সেস ডিফল্টভাবে বন্ধ থাকে। অ্যাক্সেস সর্বোচ্চ ২৪ ঘণ্টার; কারণ ও পরিধি অডিট লগে সংরক্ষিত হয়। শুধু ভেরিফাইড, সক্রিয় ও সাপোর্ট অ্যাক্সেস অনুমতিপ্রাপ্ত এজেন্টকে অ্যাক্সেস দেওয়া যায়।</p></CardContent></Card>
    <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-center sm:justify-between"><div><CardTitle className="flex items-center gap-2"><LifeBuoy className="size-5" /> ওয়ার্কস্পেস সাপোর্ট অ্যাক্সেস</CardTitle><CardDescription className="mt-1">সময়সীমাবদ্ধ সাপোর্ট অ্যাক্সেস দেখুন এবং প্রয়োজনে তাৎক্ষণিকভাবে প্রত্যাহার করুন।</CardDescription></div><Button onClick={() => setCreateOpen(true)}><Plus /> অ্যাক্সেস দিন</Button></CardHeader><CardContent className="pt-4"><form className="grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_12rem_auto]" onSubmit={submitSearch}><div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="ওয়ার্কস্পেস বা এজেন্ট" aria-label="অ্যাক্সেস খুঁজুন" /></div><NativeSelect value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} aria-label="অ্যাক্সেসের অবস্থা"><option value="active">সক্রিয়</option><option value="expired">মেয়াদোত্তীর্ণ</option><option value="revoked">প্রত্যাহৃত</option></NativeSelect><Button variant="outline" type="submit">খুঁজুন</Button></form></CardContent></Card>
    <DataTable columns={columns} rows={query.data?.data} rowKey={(grant) => grant.id} isLoading={query.isLoading} error={query.error} onRetry={() => { void query.refetch(); }} meta={query.data?.meta} onPageChange={setPage} sort="createdAt" order="desc" mobileTitle={(grant) => grant.tenant.name} empty={<div className="px-6 py-12 text-center"><p className="font-medium">কোনো অ্যাক্সেস নেই</p><p className="mt-1 text-sm text-muted-foreground">ফিল্টার বদলান অথবা সাপোর্ট অ্যাক্সেস দিন।</p></div>} />
    <CreateSupportGrantDialog open={createOpen} onOpenChange={setCreateOpen} agents={agents.data ?? []} onCreated={async () => { await client.invalidateQueries({ queryKey: listKey }); }} />
  </div>;
}

function CreateSupportGrantDialog({ open, onOpenChange, agents, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; agents: SupportAgent[]; onCreated: () => Promise<void> }) {
  const [tenantId, setTenantId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [scopes, setScopes] = useState<SupportScope[]>(["metadata", "properties"]);
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState("4");
  const tenants = useQuery({ queryKey: ["platform", "support", "tenant-options"], queryFn: () => listPlatformTenants({ page: 1, pageSize: 100 }), enabled: open });
  const client = useQueryClient();
  const mutation = useMutation({ mutationFn: () => createSupportGrant({ tenantId, platformUserId: agentId, scope: scopes, reason: reason.trim(), expiresAt: new Date(Date.now() + Number(hours) * 60 * 60 * 1000).toISOString() }), onSuccess: async () => { toast.success("সাপোর্ট অ্যাক্সেস দেওয়া হয়েছে"); onOpenChange(false); setTenantId(""); setAgentId(""); setReason(""); await onCreated(); await client.invalidateQueries({ queryKey: ["platform", "audit"] }); }, onError: (error) => toast.error("অ্যাক্সেস দেওয়া যায়নি", { description: errorText(error) }) });
  const tenantsWithWorkspaces = tenants.data?.data ?? [];
  function toggleScope(scope: SupportScope, checked: boolean) { setScopes((current) => checked ? [...current, scope] : current.filter((item) => item !== scope)); }
  return <Dialog open={open} onOpenChange={(next) => { if (!mutation.isPending) onOpenChange(next); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>সাপোর্ট অ্যাক্সেস দিন</DialogTitle><DialogDescription>এজেন্ট, ওয়ার্কস্পেস, পরিধি, কারণ ও মেয়াদ নির্দিষ্ট করুন। অ্যাক্সেস তৈরি হলেই সময় গণনা শুরু হবে।</DialogDescription></DialogHeader><form id="support-grant-form" className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><FormField id="support-workspace" label="ওয়ার্কস্পেস" required><NativeSelect id="support-workspace" value={tenantId} onChange={(event) => setTenantId(event.target.value)} disabled={tenants.isLoading} required><option value="">{tenants.isLoading ? "ওয়ার্কস্পেস লোড হচ্ছে…" : "ওয়ার্কস্পেস নির্বাচন করুন"}</option>{tenantsWithWorkspaces.map((tenant: PlatformTenant) => <option key={tenant.id} value={tenant.id}>{tenant.name} · {tenant.slug} · {tenant.status}</option>)}</NativeSelect></FormField><FormField id="support-agent" label="সাপোর্ট এজেন্ট" required><NativeSelect id="support-agent" value={agentId} onChange={(event) => setAgentId(event.target.value)} required><option value="">ভেরিফাইড সাপোর্ট এজেন্ট নির্বাচন করুন</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.email}</option>)}</NativeSelect>{agents.length === 0 ? <p className="text-xs text-muted-foreground">কোনো উপযুক্ত এজেন্ট পাওয়া যায়নি। আগে সাপোর্ট অ্যাক্সেস দেখার অনুমতি দিন এবং তাদের অ্যাকাউন্ট ভেরিফাই করুন।</p> : null}</FormField><fieldset className="space-y-2"><legend className="text-sm font-medium">অ্যাক্সেসের পরিধি <span className="text-destructive">*</span></legend>{(Object.entries(scopeLabels) as Array<[SupportScope, string]>).map(([scope, label]) => <label key={scope} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm"><input type="checkbox" checked={scopes.includes(scope)} onChange={(event) => toggleScope(scope, event.target.checked)} /><span className="flex-1">{label}</span>{scope === "finance" ? <span className="text-xs text-status-warning-fg">সংবেদনশীল</span> : null}</label>)}</fieldset><div className="grid gap-4 sm:grid-cols-2"><FormField id="support-duration" label="অ্যাক্সেসের মেয়াদ" required><NativeSelect id="support-duration" value={hours} onChange={(event) => setHours(event.target.value)}>{[["1", "১ ঘণ্টা"], ["4", "৪ ঘণ্টা"], ["8", "৮ ঘণ্টা"], ["24", "২৪ ঘণ্টা"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</NativeSelect></FormField><FormField id="support-reason" label="কারণ" required><Input id="support-reason" value={reason} onChange={(event) => setReason(event.target.value)} minLength={10} maxLength={500} placeholder="টিকিট নম্বর ও সাপোর্টের প্রয়োজন" required /></FormField></div></form><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>বাতিল</Button><Button type="submit" form="support-grant-form" disabled={mutation.isPending || !tenantId || !agentId || scopes.length === 0 || reason.trim().length < 10 || agents.length === 0}>{mutation.isPending ? "দেওয়া হচ্ছে…" : "অ্যাক্সেস দিন"}</Button></DialogFooter></DialogContent></Dialog>;
}
