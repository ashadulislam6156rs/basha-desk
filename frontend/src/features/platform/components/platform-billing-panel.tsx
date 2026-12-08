"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, Download, Eye, FilePlus2, Printer, Search, X } from "lucide-react";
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
import { createPlatformInvoice, listPlatformInvoices, previewPlatformInvoice, markPlatformInvoicePaid, voidPlatformInvoice, type PlatformInvoice, type PlatformInvoiceStatus } from "../api/platform-billing.api";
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
  const [viewInvoice, setViewInvoice] = useState<PlatformInvoice | null>(null);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [method, setMethod] = useState<"CASH" | "BKASH" | "NAGAD" | "ROCKET" | "BANK" | "CARD" | "OTHER">("BKASH");
  const [reference, setReference] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const query = useQuery({ queryKey: [...key, filters], queryFn: () => listPlatformInvoices({ ...filters, pageSize: 25 }) });
  const refresh = async () => { await client.invalidateQueries({ queryKey: key }); await client.invalidateQueries({ queryKey: ["platform", "tenants"] }); };
  const paidMutation = useMutation({ mutationFn: () => markPlatformInvoicePaid(paidInvoice!.id, { method, ...(reference.trim() ? { reference: reference.trim() } : {}) }), onSuccess: async () => { toast.success("পেমেন্ট রেকর্ড হয়েছে"); setPaidInvoice(null); setReference(""); await refresh(); }, onError: (error) => toast.error("পেমেন্ট রেকর্ড হয়নি", { description: errorText(error) }) });
  const voidMutation = useMutation({ mutationFn: () => voidPlatformInvoice(voidInvoice!.id, voidReason.trim()), onSuccess: async () => { toast.success("ইনভয়েস বাতিল হয়েছে"); setVoidInvoice(null); setVoidReason(""); await refresh(); }, onError: (error) => toast.error("ইনভয়েস বাতিল হয়নি", { description: errorText(error) }) });
  async function downloadInvoicePdf(invoice: PlatformInvoice) {
    const source = document.getElementById("platform-invoice-print-root");
    if (!source) { toast.error("Invoice PDF content is unavailable."); return; }
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;background:#fff;color:#111;padding:48px;box-sizing:border-box;font-family:'Hind Siliguri',sans-serif";
    const clone = source.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    clone.className = "";
    clone.style.cssText = "display:block;width:100%;background:#fff;color:#111";
    wrapper.appendChild(clone);
    document.body.appendChild(wrapper);
    setDownloadingInvoice(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
      const canvas = await html2canvas(wrapper, { scale: 2, backgroundColor: "#ffffff" });
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imageHeight = (canvas.height * pageWidth) / canvas.width;
      const image = canvas.toDataURL("image/jpeg", 0.95);
      let offset = 0;
      do {
        if (offset > 0) pdf.addPage();
        pdf.addImage(image, "JPEG", 0, -offset, pageWidth, imageHeight);
        offset += pageHeight;
      } while (offset < imageHeight - 1);
      pdf.save(`${invoice.number}.pdf`);
      toast.success("Invoice PDF downloaded.");
    } catch {
      toast.error("Could not download the invoice PDF.");
    } finally {
      wrapper.remove();
      setDownloadingInvoice(false);
    }
  }

  const columns = useMemo<Column<PlatformInvoice>[]>(() => [
    { key: "number", header: "ইনভয়েস", sortKey: "number", cell: (item) => <span className="font-mono text-xs font-semibold">{item.number}</span> },
    { key: "tenant", header: "ওয়ার্কস্পেস", cell: (item) => <span><span className="block font-medium">{item.tenant.name}</span><span className="text-xs text-muted-foreground">{item.tenant.slug}</span></span> },
    { key: "amount", header: "পরিমাণ", align: "right", cell: (item) => <span><Money value={item.amount} locale="en" />{Number(item.discountAmount) > 0 ? <span className="block text-xs text-muted-foreground"><s><Money value={item.subtotal} locale="en" /></s> · {item.offerName ?? "Discount"}</span> : null}</span> },
    { key: "period", header: "বিলিং সময়কাল", cell: (item) => <span className="whitespace-nowrap text-xs">{formatDate(item.periodStart, "en")} – {formatDate(item.periodEnd, "en")}</span> },
    { key: "dueDate", header: "পরিশোধের তারিখ", sortKey: "dueDate", cell: (item) => <span className="whitespace-nowrap text-xs">{formatDate(item.dueDate, "en")}</span> },
    { key: "status", header: "অবস্থা", cell: (item) => <StatusPill kind="invoice" status={item.status} /> },
    { key: "actions", header: "কার্যক্রম", align: "right", cell: (item) => <div className="flex flex-wrap items-center justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setViewInvoice(item)}><Eye className="size-4" />View</Button>{item.status === "ISSUED" ? <><Button size="sm" onClick={() => { setPaidInvoice(item); setMethod("BKASH"); setReference(""); }}><CheckCircle2 className="size-4" />পরিশোধিত করুন</Button><Button size="sm" variant="outline" onClick={() => { setVoidInvoice(item); setVoidReason(""); }}><Ban className="size-4" />বাতিল করুন</Button></> : item.paidAt ? <span className="text-xs text-muted-foreground">{formatDate(item.paidAt, "en")}</span> : null}</div> },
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
    <Dialog open={Boolean(viewInvoice)} onOpenChange={(open) => { if (!open) setViewInvoice(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Invoice details</DialogTitle>
          <DialogDescription>{viewInvoice ? `${viewInvoice.number} \u00b7 ${viewInvoice.tenant.name}` : ""}</DialogDescription>
        </DialogHeader>
        {viewInvoice ? (
          <div className="space-y-5">
            <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Workspace</dt><dd>{viewInvoice.tenant.name} ({viewInvoice.tenant.slug})</dd>
              <dt className="text-muted-foreground">Status</dt><dd>{statusNames[viewInvoice.status]}</dd>
              <dt className="text-muted-foreground">Billing period</dt><dd>{formatDate(viewInvoice.periodStart, "en")} &ndash; {formatDate(viewInvoice.periodEnd, "en")}</dd>
              <dt className="text-muted-foreground">Due date</dt><dd>{formatDate(viewInvoice.dueDate, "en")}</dd>
              <dt className="text-muted-foreground">Issued</dt><dd>{viewInvoice.issuedAt ? formatDate(viewInvoice.issuedAt, "en") : "\u2014"}</dd>
              {Number(viewInvoice.discountAmount) > 0 ? <><dt className="text-muted-foreground">List price</dt><dd><Money value={viewInvoice.subtotal} locale="en" /> {viewInvoice.currency}</dd><dt className="text-muted-foreground">Discount{viewInvoice.offerName ? ` (${viewInvoice.offerName}${viewInvoice.offerCode ? ` · ${viewInvoice.offerCode}` : ""})` : ""}</dt><dd>&minus; <Money value={viewInvoice.discountAmount} locale="en" /> {viewInvoice.currency}</dd></> : null}
              <dt className="text-muted-foreground">{Number(viewInvoice.discountAmount) > 0 ? "Total payable" : "Amount"}</dt><dd className="font-semibold"><Money value={viewInvoice.amount} locale="en" /> {viewInvoice.currency}</dd>
            </dl>
            {viewInvoice.platformPaymentsByPlatformInvoice.length > 0 ? (
              <section className="space-y-2 border-t border-border pt-4">
                <h3 className="font-semibold">Payment details</h3>
                {viewInvoice.platformPaymentsByPlatformInvoice.map((payment) => (
                  <dl key={payment.id} className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
                    <dt className="text-muted-foreground">Paid at</dt><dd>{formatDate(payment.paidAt, "en")}</dd>
                    <dt className="text-muted-foreground">Method</dt><dd>{payment.method}</dd>
                    <dt className="text-muted-foreground">Reference</dt><dd className="break-all">{payment.reference || "\u2014"}</dd>
                    <dt className="text-muted-foreground">Paid amount</dt><dd><Money value={payment.amount} locale="en" /> {viewInvoice.currency}</dd>
                  </dl>
                ))}
              </section>
            ) : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => window.print()}><Printer className="size-4" />Print</Button>
          <Button type="button" onClick={() => viewInvoice && void downloadInvoicePdf(viewInvoice)} disabled={downloadingInvoice}>{downloadingInvoice ? "Preparing PDF..." : <><Download className="size-4" />Download PDF</>}</Button>
          <Button type="button" variant="ghost" onClick={() => setViewInvoice(null)}><X className="size-4" />Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <div id="platform-invoice-print-root" className="hidden print:block">
      {viewInvoice ? (
        <main className="mx-auto max-w-3xl space-y-8">
          <header className="flex items-start justify-between border-b-2 border-[#114f4d] pb-5">
            <div><p className="text-2xl font-bold text-[#114f4d]">Basha Desk</p><p className="text-sm">Property & Rental Management</p></div>
            <div className="text-right"><h1 className="text-xl font-bold">Platform subscription invoice</h1><p>{viewInvoice.number}</p></div>
          </header>
          <section className="grid grid-cols-2 gap-6 text-sm">
            <div><p className="font-semibold">Bill to</p><p>{viewInvoice.tenant.name}</p><p>{viewInvoice.tenant.slug}</p></div>
            <div><p className="font-semibold">Invoice details</p><p>Status: {statusNames[viewInvoice.status]}</p><p>Issued: {viewInvoice.issuedAt ? formatDate(viewInvoice.issuedAt, "en") : "\u2014"}</p><p>Due: {formatDate(viewInvoice.dueDate, "en")}</p></div>
          </section>
          <table className="w-full border-collapse text-sm"><thead><tr><th className="border border-gray-400 p-3 text-left">Description</th><th className="border border-gray-400 p-3 text-left">Billing period</th><th className="border border-gray-400 p-3 text-right">Amount</th></tr></thead><tbody><tr><td className="border border-gray-400 p-3">Subscription</td><td className="border border-gray-400 p-3">{formatDate(viewInvoice.periodStart, "en")} &ndash; {formatDate(viewInvoice.periodEnd, "en")}</td><td className="border border-gray-400 p-3 text-right">{viewInvoice.currency} {viewInvoice.subtotal}</td></tr>{Number(viewInvoice.discountAmount) > 0 ? <tr><td className="border border-gray-400 p-3" colSpan={2}>Discount{viewInvoice.offerName ? ` — ${viewInvoice.offerName}${viewInvoice.offerCode ? ` (${viewInvoice.offerCode})` : ""}` : ""}</td><td className="border border-gray-400 p-3 text-right">&minus; {viewInvoice.currency} {viewInvoice.discountAmount}</td></tr> : null}<tr><td className="border border-gray-400 p-3 font-semibold" colSpan={2}>Total payable</td><td className="border border-gray-400 p-3 text-right font-semibold">{viewInvoice.currency} {viewInvoice.amount}</td></tr></tbody></table>
          {viewInvoice.platformPaymentsByPlatformInvoice.map((payment) => <section key={payment.id} className="space-y-1 border-t border-gray-300 pt-4 text-sm"><h2 className="font-semibold">Payment receipt</h2><p>Paid: {formatDate(payment.paidAt, "en")}</p><p>Method: {payment.method}</p><p>Reference: {payment.reference || "\u2014"}</p><p>Amount received: {viewInvoice.currency} {payment.amount}</p></section>)}
          <footer className="border-t pt-4 text-xs text-gray-600">Generated by Basha Desk Platform Administration.</footer>
        </main>
      ) : null}
    </div>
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
  const [promoCode, setPromoCode] = useState("");
  const [skipOffers, setSkipOffers] = useState(false);
  const tenants = useQuery({ queryKey: ["platform", "billing", "billable-tenants"], queryFn: () => listPlatformTenants({ page: 1, pageSize: 100 }), enabled: open });
  const draft = () => ({ tenantId, months: Number(months), dueInDays: Number(dueInDays), ...(amount.trim() ? { amount: Number(amount) } : {}), ...(promoCode.trim() ? { promoCode: promoCode.trim() } : {}), ...(skipOffers ? { skipOffers: true } : {}) });
  const ready = Boolean(tenantId) && Number(months) >= 1 && Number(months) <= 24;
  const preview = useQuery({
    queryKey: ["platform", "billing", "invoice-preview", tenantId, months, amount, promoCode, skipOffers],
    queryFn: () => previewPlatformInvoice(draft()),
    enabled: open && ready, retry: false,
  });
  const mutation = useMutation({ mutationFn: () => createPlatformInvoice(draft()), onSuccess: async () => { toast.success("ইনভয়েস তৈরি হয়েছে"); onOpenChange(false); setTenantId(""); setAmount(""); setPromoCode(""); setSkipOffers(false); await onCreated(); await client.invalidateQueries({ queryKey: key }); await client.invalidateQueries({ queryKey: ["platform", "billing", "offers"] }); }, onError: (error) => toast.error("ইনভয়েস তৈরি হয়নি", { description: errorText(error) }) });
  const billable = (tenants.data?.data ?? []).filter((tenant: PlatformTenant) => tenant.subscription && ["TRIALING", "ACTIVE", "PAST_DUE"].includes(tenant.subscription.status));
  const p = preview.data;
  return <Dialog open={open} onOpenChange={(next) => { if (!mutation.isPending) onOpenChange(next); }}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>সাবস্ক্রিপশন ইনভয়েস তৈরি করুন</DialogTitle><DialogDescription>ইনভয়েসটি নির্বাচিত ওয়ার্কস্পেসের চলমান সাবস্ক্রিপশন সময়কালের জন্য ইস্যু হবে।</DialogDescription></DialogHeader><form id="create-platform-invoice" className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><FormField id="invoice-tenant" label="ওয়ার্কস্পেস" required><NativeSelect id="invoice-tenant" value={tenantId} onChange={(event) => setTenantId(event.target.value)} required disabled={tenants.isLoading}><option value="">{tenants.isLoading ? "ওয়ার্কস্পেস লোড হচ্ছে…" : "ওয়ার্কস্পেস বেছে নিন"}</option>{billable.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name} · {tenant.subscription?.plan.nameEn}</option>)}</NativeSelect><p className="text-xs text-muted-foreground">শুধু চলমান সাবস্ক্রিপশন থাকা সক্রিয় ওয়ার্কস্পেস দেখানো হচ্ছে।</p></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="invoice-months" label="মাস" required><Input id="invoice-months" type="number" min={1} max={24} value={months} onChange={(event) => setMonths(event.target.value)} required /></FormField><FormField id="invoice-due-days" label="কত দিনে পরিশোধ" required><Input id="invoice-due-days" type="number" min={0} max={60} value={dueInDays} onChange={(event) => setDueInDays(event.target.value)} required /></FormField></div><FormField id="invoice-amount" label="পরিমাণ (ঐচ্ছিক)"><Input id="invoice-amount" type="number" min="0.01" max="10000000" step="0.01" placeholder="প্ল্যান মূল্য × মাস" value={amount} onChange={(event) => setAmount(event.target.value)} /><p className="text-xs text-muted-foreground">প্ল্যানের নির্ধারিত দাম ব্যবহার করতে খালি রাখুন।</p></FormField>
    <FormField id="invoice-promo" label="প্রোমো কোড (ঐচ্ছিক)"><Input id="invoice-promo" value={promoCode} onChange={(event) => setPromoCode(event.target.value.toUpperCase())} maxLength={40} placeholder="যেমন EID30" disabled={skipOffers} autoComplete="off" /><p className="text-xs text-muted-foreground">কোড দিলে অফারটি ওয়ার্কস্পেসে যুক্ত হবে। স্বয়ংক্রিয় অফার ও আগে যুক্ত অফার নিজে থেকেই প্রযোজ্য।</p></FormField>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={skipOffers} onChange={(event) => setSkipOffers(event.target.checked)} className="size-4" /> এই ইনভয়েসে কোনো ছাড় প্রয়োগ করবেন না</label>
    {ready ? <div className="rounded-lg border bg-muted/30 p-3 text-sm" aria-live="polite">
      {preview.isLoading ? <p className="text-muted-foreground">হিসাব হচ্ছে…</p> : preview.isError ? <p className="text-destructive">{errorText(preview.error)}</p> : p ? <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">মূল দাম</dt><dd className="text-right"><Money value={p.subtotal} locale="en" /> {p.currency}</dd>
        {p.discount > 0 ? <><dt className="text-muted-foreground">ছাড়{p.offer ? ` · ${p.offer.name}` : ""}</dt><dd className="text-right text-primary">&minus; <Money value={p.discount} locale="en" /> {p.currency}</dd></> : <><dt className="text-muted-foreground">ছাড়</dt><dd className="text-right text-muted-foreground">প্রযোজ্য নয়</dd></>}
        <dt className="border-t pt-1 font-semibold">পরিশোধযোগ্য মোট</dt><dd className="border-t pt-1 text-right font-semibold"><Money value={p.total} locale="en" /> {p.currency}</dd>
      </dl> : null}
    </div> : null}
    </form><DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>বাতিল</Button><Button type="submit" form="create-platform-invoice" disabled={mutation.isPending || !tenantId || tenants.isLoading || billable.length === 0 || preview.isError}>{mutation.isPending ? "তৈরি হচ্ছে…" : "ইনভয়েস ইস্যু করুন"}</Button></DialogFooter></DialogContent></Dialog>;
}
