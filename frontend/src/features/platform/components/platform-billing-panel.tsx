"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePlus2, Search } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/common/data-table";
import { FormField, NativeSelect } from "@/components/common/form-field";
import { Money } from "@/components/common/money";
import { StatusPill } from "@/components/common/status-pill";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createPlatformInvoice, listPlatformInvoices, markPlatformInvoicePaid, voidPlatformInvoice, type PlatformInvoice, type PlatformInvoiceStatus } from "../api/platform-billing.api";
import { listPlatformTenants, type PlatformTenant } from "../api/platform-tenants.api";

const key = ["platform", "billing", "invoices"];
const statusNames: Record<PlatformInvoiceStatus, string> = { DRAFT: "খসড়া", ISSUED: "ইস্যু করা", PAID: "পরিশোধিত", VOID: "বাতিল" };
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।";

export function PlatformBillingPanel() {
  const client = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState<{ search?: string; status?: PlatformInvoiceStatus; page: number; sort: string; order: "asc" | "desc" }>({ page: 1, sort: "createdAt", order: "desc" });
  const [createOpen, setCreateOpen] = useState(false);
  const [paidInvoice, setPaidInvoice] = useState<PlatformInvoice | null>(null);
  const [voidInvoice, setVoidInvoice] = useState<PlatformInvoice | null>(null);
  const [method, setMethod] = useState<"CASH" | "BKASH" | "NAGAD" | "ROCKET" | "BANK" | "CARD" | "OTHER">("BKASH");
  const [reference, setReference] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const query = useQuery({ queryKey: [...key, filters], queryFn: () => listPlatformInvoices({ ...filters, pageSize: 25 }) });
  const refresh = async () => { await client.invalidateQueries({ queryKey: key }); await client.invalidateQueries({ queryKey: ["platform", "tenants"] }); };
  const paidMutation = useMutation({ mutationFn: () => markPlatformInvoicePaid(paidInvoice!.id, { method, ...(reference.trim() ? { reference: reference.trim() } : {}) }), onSuccess: async () => { toast.success("পেমেন্ট রেকর্ড হয়েছে"); setPaidInvoice(null); setReference(""); await refresh(); }, onError: (error) => toast.error("পেমেন্ট রেকর্ড হয়নি", { description: errorText(error) }) });
  const voidMutation = useMutation({ mutationFn: () => voidPlatformInvoice(voidInvoice!.id, voidReason.trim()), onSuccess: async () => { toast.success("ইনভয়েস বাতিল হয়েছে"); setVoidInvoice(null); setVoidReason(""); await refresh(); }, onError: (error) => toast.error("ইনভয়েস বাতিল হয়নি", { description: errorText(error) }) });
  const columns = useMemo<Column<PlatformInvoice>[]>(() => [
    { key: "number", header: "ইনভয়েস", sortKey: "number", cell: (item) => <span className="font-mono text-xs font-semibold">{item.number}</span> },
    { key: "tenant", header: "ওয়ার্কস্পেস", cell: (item) => <span><span className="block font-medium">{item.tenant.name}</span><span className="text-xs text-muted-foreground">{item.tenant.slug}</span></span> },
    { key: "amount", header: "পরিমাণ", align: "right", cell: (item) => <Money value={item.amount} locale="en" /> },
    { key: "period", header: "বিলিং সময়কাল", cell: (item) => <span className="whitespace-nowrap text-xs">{formatDate(item.periodStart, "en")} – {formatDate(item.periodEnd, "en")}</span> },
    { key: "dueDate", header: "পরিশোধের তারিখ", sortKey: "dueDate", cell: (item) => <span className="whitespace-nowrap text-xs">{formatDate(item.dueDate, "en")}</span> },
    { key: "status", header: "অবস্থা", cell: (item) => <StatusPill kind="invoice" status={item.status} /> },
    { key: "actions", header: "কার্যক্রম", align: "right", cell: (item) => item.status === "ISSUED" ? <div className="flex justify-end gap-2"><Button size="sm" onClick={() => { setPaidInvoice(item); setMethod("BKASH"); setReference(""); }}>পরিশোধিত করুন</Button><Button size="sm" variant="outline" onClick={() => { setVoidInvoice(item); setVoidReason(""); }}>বাতিল করুন</Button></div> : <span className="text-xs text-muted-foreground">{item.paidAt ? `পরিশোধ ${formatDate(item.paidAt, "en")}` : "—"}</span> },
  ], []);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const status = String(data.get("status") ?? "");
    setFilters((current) => ({ ...current, page: 1, search: searchInput.trim() || undefined, status: status ? status as PlatformInvoiceStatus : undefined }));
  }

  return <div className="space-y-5">
    <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-center sm:justify-between"><div><CardTitle>প্ল্যাটফর্ম ইনভয়েস</CardTitle><CardDescription className="mt-1">সাবস্ক্রিপশন পেমেন্ট ব্যবস্থাপনা। টেন্যান্টের ভাড়ার ইনভয়েস আলাদা।</CardDescription></div><Button onClick={() => setCreateOpen(true)}><FilePlus2 /> ইনভয়েস তৈরি করুন</Button></CardHeader><CardContent className="pt-4"><form className="grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_12rem_auto]" onSubmit={applyFilters}><div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="ইনভয়েস নম্বর বা ওয়ার্কস্পেস" aria-label="ইনভয়েস খুঁজুন" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /></div><NativeSelect name="status" defaultValue={filters.status ?? ""} aria-label="অবস্থা অনুযায়ী ইনভয়েস ফিল্টার"><option value="">সব অবস্থা</option>{Object.entries(statusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</NativeSelect><Button type="submit" variant="outline">ফিল্টার প্রয়োগ করুন</Button></form></CardContent></Card>
    <DataTable columns={columns} rows={query.data?.data} rowKey={(item) => item.id} isLoading={query.isLoading} error={query.error} onRetry={() => { void query.refetch(); }} meta={query.data?.meta} onPageChange={(page) => setFilters((current) => ({ ...current, page }))} sort={filters.sort} order={filters.order} onSort={(sort) => setFilters((current) => ({ ...current, page: 1, sort, order: current.sort === sort && current.order === "desc" ? "asc" : "desc" }))} mobileTitle={(item) => item.number} empty={<div className="px-6 py-12 text-center"><p className="font-medium">কোনো ইনভয়েস পাওয়া যায়নি</p><p className="mt-1 text-sm text-muted-foreground">ফিল্টার বদলান বা নতুন ইনভয়েস তৈরি করুন।</p></div>} />
    <CreateInvoiceDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={refresh} />
    <Dialog open={Boolean(paidInvoice)} onOpenChange={(open) => { if (!open && !paidMutation.isPending) setPaidInvoice(null); }}><DialogContent><DialogHeader><DialogTitle>পেমেন্ট রেকর্ড করুন</DialogTitle><DialogDescription>{paidInvoice ? `${paidInvoice.number} · ${paidInvoice.tenant.name} · ${paidInvoice.currency} ${paidInvoice.amount}` : ""}</DialogDescription></DialogHeader><div className="space-y-4"><FormField id="payment-method" label="পেমেন্ট পদ্ধতি" required><NativeSelect id="payment-method" value={method} onChange={(event) => setMethod(event.target.value as typeof method)}>{["BKASH", "NAGAD", "ROCKET", "BANK", "CARD", "CASH", "OTHER"].map((item) => <option key={item} value={item}>{item}</option>)}</NativeSelect></FormField><FormField id="payment-reference" label={`লেনদেন রেফারেন্স${["CASH", "OTHER"].includes(method) ? " (ঐচ্ছিক)" : " (আবশ্যক)"}`}><Input id="payment-reference" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={120} /></FormField></div><DialogFooter><Button variant="outline" onClick={() => setPaidInvoice(null)} disabled={paidMutation.isPending}>বাতিল</Button><Button onClick={() => paidMutation.mutate()} disabled={paidMutation.isPending || (!["CASH", "OTHER"].includes(method) && !reference.trim())}>{paidMutation.isPending ? "সংরক্ষণ হচ্ছে…" : "পেমেন্ট নিশ্চিত করুন"}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={Boolean(voidInvoice)} onOpenChange={(open) => { if (!open && !voidMutation.isPending) setVoidInvoice(null); }}><DialogContent><DialogHeader><DialogTitle>ইনভয়েস বাতিল করুন</DialogTitle><DialogDescription>{voidInvoice ? `${voidInvoice.number} · ${voidInvoice.tenant.name}` : ""} — এটি ফেরানো যাবে না।</DialogDescription></DialogHeader><FormField id="void-reason" label="কারণ" required><Input id="void-reason" value={voidReason} onChange={(event) => setVoidReason(event.target.value)} minLength={3} maxLength={500} /></FormField><DialogFooter><Button variant="outline" onClick={() => setVoidInvoice(null)} disabled={voidMutation.isPending}>বাতিল</Button><Button variant="destructive" onClick={() => voidMutation.mutate()} disabled={voidMutation.isPending || voidReason.trim().length < 3}>{voidMutation.isPending ? "বাতিল হচ্ছে…" : "ইনভয়েস বাতিল করুন"}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}

function CreateInvoiceDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated: () => Promise<void> }) {
  const client = useQueryClient();
  const [tenantId, setTenantId] = useState("");
  const [months, setMonths] = useState("12");
  const [amount, setAmount] = useState("");
  const [dueInDays, setDueInDays] = useState("7");
  const tenants = useQuery({ queryKey: ["platform", "billing", "billable-tenants"], queryFn: () => listPlatformTenants({ page: 1, pageSize: 100 }), enabled: open });
  const mutation = useMutation({ mutationFn: () => createPlatformInvoice({ tenantId, months: Number(months), dueInDays: Number(dueInDays), ...(amount.trim() ? { amount: Number(amount) } : {}) }), onSuccess: async () => { toast.success("ইনভয়েস তৈরি হয়েছে"); onOpenChange(false); setTenantId(""); setAmount(""); await onCreated(); await client.invalidateQueries({ queryKey: key }); }, onError: (error) => toast.error("ইনভয়েস তৈরি হয়নি", { description: errorText(error) }) });
  const billable = (tenants.data?.data ?? []).filter((tenant: PlatformTenant) => tenant.subscription && ["TRIALING", "ACTIVE", "PAST_DUE"].includes(tenant.subscription.status));
  return <Dialog open={open} onOpenChange={(next) => { if (!mutation.isPending) onOpenChange(next); }}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>সাবস্ক্রিপশন ইনভয়েস তৈরি করুন</DialogTitle><DialogDescription>ইনভয়েসটি নির্বাচিত ওয়ার্কস্পেসের চলমান সাবস্ক্রিপশন সময়কালের জন্য ইস্যু হবে।</DialogDescription></DialogHeader><form id="create-platform-invoice" className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><FormField id="invoice-tenant" label="ওয়ার্কস্পেস" required><NativeSelect id="invoice-tenant" value={tenantId} onChange={(event) => setTenantId(event.target.value)} required disabled={tenants.isLoading}><option value="">{tenants.isLoading ? "ওয়ার্কস্পেস লোড হচ্ছে…" : "ওয়ার্কস্পেস বেছে নিন"}</option>{billable.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name} · {tenant.subscription?.plan.nameEn}</option>)}</NativeSelect><p className="text-xs text-muted-foreground">শুধু চলমান সাবস্ক্রিপশন থাকা সক্রিয় ওয়ার্কস্পেস দেখানো হচ্ছে।</p></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="invoice-months" label="মাস" required><Input id="invoice-months" type="number" min={1} max={24} value={months} onChange={(event) => setMonths(event.target.value)} required /></FormField><FormField id="invoice-due-days" label="কত দিনে পরিশোধ" required><Input id="invoice-due-days" type="number" min={0} max={60} value={dueInDays} onChange={(event) => setDueInDays(event.target.value)} required /></FormField></div><FormField id="invoice-amount" label="পরিমাণ (ঐচ্ছিক)"><Input id="invoice-amount" type="number" min="0.01" max="10000000" step="0.01" placeholder="প্ল্যান মূল্য × মাস" value={amount} onChange={(event) => setAmount(event.target.value)} /><p className="text-xs text-muted-foreground">প্ল্যানের নির্ধারিত দাম ব্যবহার করতে খালি রাখুন।</p></FormField></form><DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>বাতিল</Button><Button type="submit" form="create-platform-invoice" disabled={mutation.isPending || !tenantId || tenants.isLoading || billable.length === 0}>{mutation.isPending ? "তৈরি হচ্ছে…" : "ইনভয়েস ইস্যু করুন"}</Button></DialogFooter></DialogContent></Dialog>;
}
