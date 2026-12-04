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
const scopeLabels: Record<SupportScope, string> = { metadata: "Workspace metadata", properties: "Properties", finance: "Financial data" };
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
  const revokeMutation = useMutation({ mutationFn: revokeSupportGrant, onSuccess: async () => { toast.success("Support access revoke হয়েছে"); await client.invalidateQueries({ queryKey: listKey }); }, onError: (error) => toast.error("Access revoke হয়নি", { description: errorText(error) }) });
  const columns = useMemo<Column<SupportGrant>[]>(() => [
    { key: "workspace", header: "Workspace", cell: (grant) => <span><span className="block font-medium">{grant.tenant.name}</span><span className="text-xs text-muted-foreground">{grant.tenant.slug} · {grant.tenant.status}</span></span> },
    { key: "agent", header: "Support agent", cell: (grant) => <span><span className="block font-medium">{grant.agent.name}</span><span className="text-xs text-muted-foreground">{grant.agent.email}</span></span> },
    { key: "scope", header: "Scope", cell: (grant) => <span className="flex max-w-56 flex-wrap gap-1">{grant.scope.map((item) => <span key={item} className={`rounded-full px-2 py-0.5 text-[11px] ${item === "finance" ? "bg-status-warning-bg text-status-warning-fg" : "bg-secondary text-secondary-foreground"}`}>{scopeLabels[item]}</span>)}</span> },
    { key: "reason", header: "Reason", cell: (grant) => <span className="block max-w-52 truncate" title={grant.reason}>{grant.reason}</span> },
    { key: "expiresAt", header: "Expires", sortKey: "expiresAt", cell: (grant) => <span className="whitespace-nowrap text-xs">{formatDateTime(grant.expiresAt, "en")}</span> },
    { key: "actions", header: "Action", align: "right", cell: (grant) => status === "active" && !grant.revokedAt ? <Button size="sm" variant="destructive" disabled={revokeMutation.isPending} onClick={() => revokeMutation.mutate(grant.id)}>Revoke</Button> : <span className="text-xs text-muted-foreground">{status === "revoked" ? `Revoked ${formatDateTime(grant.revokedAt, "en")}` : "Expired"}</span> },
  ], [revokeMutation, status]);
  function submitSearch(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }

  return <div className="space-y-5">
    <Card className="border-status-warning-fg/20"><CardContent className="flex items-start gap-3 p-4"><ShieldAlert className="mt-0.5 size-5 shrink-0 text-status-warning-fg" /><p className="text-sm text-muted-foreground">Finance access default-এ বন্ধ থাকে। Grant সর্বোচ্চ ২৪ ঘণ্টার; reason ও scope audit log-এ সংরক্ষিত হয়। শুধু verified, active Support Access permission-সহ agent-কে grant করা যায়।</p></CardContent></Card>
    <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-center sm:justify-between"><div><CardTitle className="flex items-center gap-2"><LifeBuoy className="size-5" /> Workspace support grants</CardTitle><CardDescription className="mt-1">সময়সীমাবদ্ধ support access দেখুন এবং প্রয়োজনে তাৎক্ষণিকভাবে revoke করুন।</CardDescription></div><Button onClick={() => setCreateOpen(true)}><Plus /> Grant access</Button></CardHeader><CardContent className="pt-4"><form className="grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_12rem_auto]" onSubmit={submitSearch}><div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Workspace or agent" aria-label="Search grants" /></div><NativeSelect value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} aria-label="Grant status"><option value="active">Active</option><option value="expired">Expired</option><option value="revoked">Revoked</option></NativeSelect><Button variant="outline" type="submit">Search</Button></form></CardContent></Card>
    <DataTable columns={columns} rows={query.data?.data} rowKey={(grant) => grant.id} isLoading={query.isLoading} error={query.error} onRetry={() => { void query.refetch(); }} meta={query.data?.meta} onPageChange={setPage} sort="createdAt" order="desc" mobileTitle={(grant) => grant.tenant.name} empty={<div className="px-6 py-12 text-center"><p className="font-medium">কোনো grant নেই</p><p className="mt-1 text-sm text-muted-foreground">Filter বদলান অথবা support access grant করুন।</p></div>} />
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
  const mutation = useMutation({ mutationFn: () => createSupportGrant({ tenantId, platformUserId: agentId, scope: scopes, reason: reason.trim(), expiresAt: new Date(Date.now() + Number(hours) * 60 * 60 * 1000).toISOString() }), onSuccess: async () => { toast.success("Support access grant হয়েছে"); onOpenChange(false); setTenantId(""); setAgentId(""); setReason(""); await onCreated(); await client.invalidateQueries({ queryKey: ["platform", "audit"] }); }, onError: (error) => toast.error("Access grant হয়নি", { description: errorText(error) }) });
  const tenantsWithWorkspaces = tenants.data?.data ?? [];
  function toggleScope(scope: SupportScope, checked: boolean) { setScopes((current) => checked ? [...current, scope] : current.filter((item) => item !== scope)); }
  return <Dialog open={open} onOpenChange={(next) => { if (!mutation.isPending) onOpenChange(next); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>Grant support access</DialogTitle><DialogDescription>Agent, workspace, scope, reason ও expiry নির্দিষ্ট করুন। Grant তৈরি হলেই সময় গণনা শুরু হবে।</DialogDescription></DialogHeader><form id="support-grant-form" className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><FormField id="support-workspace" label="Workspace" required><NativeSelect id="support-workspace" value={tenantId} onChange={(event) => setTenantId(event.target.value)} disabled={tenants.isLoading} required><option value="">{tenants.isLoading ? "Loading workspaces…" : "Select workspace"}</option>{tenantsWithWorkspaces.map((tenant: PlatformTenant) => <option key={tenant.id} value={tenant.id}>{tenant.name} · {tenant.slug} · {tenant.status}</option>)}</NativeSelect></FormField><FormField id="support-agent" label="Support agent" required><NativeSelect id="support-agent" value={agentId} onChange={(event) => setAgentId(event.target.value)} required><option value="">Select verified support agent</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.email}</option>)}</NativeSelect>{agents.length === 0 ? <p className="text-xs text-muted-foreground">No eligible agent found. Assign the Support Access view permission and verify their account first.</p> : null}</FormField><fieldset className="space-y-2"><legend className="text-sm font-medium">Access scope <span className="text-destructive">*</span></legend>{(Object.entries(scopeLabels) as Array<[SupportScope, string]>).map(([scope, label]) => <label key={scope} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm"><input type="checkbox" checked={scopes.includes(scope)} onChange={(event) => toggleScope(scope, event.target.checked)} /><span className="flex-1">{label}</span>{scope === "finance" ? <span className="text-xs text-status-warning-fg">Sensitive</span> : null}</label>)}</fieldset><div className="grid gap-4 sm:grid-cols-2"><FormField id="support-duration" label="Access duration" required><NativeSelect id="support-duration" value={hours} onChange={(event) => setHours(event.target.value)}>{[["1", "1 hour"], ["4", "4 hours"], ["8", "8 hours"], ["24", "24 hours"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</NativeSelect></FormField><FormField id="support-reason" label="Reason" required><Input id="support-reason" value={reason} onChange={(event) => setReason(event.target.value)} minLength={10} maxLength={500} placeholder="Ticket number and support need" required /></FormField></div></form><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button><Button type="submit" form="support-grant-form" disabled={mutation.isPending || !tenantId || !agentId || scopes.length === 0 || reason.trim().length < 10 || agents.length === 0}>{mutation.isPending ? "Granting…" : "Grant access"}</Button></DialogFooter></DialogContent></Dialog>;
}
