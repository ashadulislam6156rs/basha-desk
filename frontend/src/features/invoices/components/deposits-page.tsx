"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Scale } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/common/data-table";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { SearchInput } from "@/components/common/search-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { useListParams } from "@/hooks/use-list-params";
import { formatDate } from "@/lib/format";
import { useT } from "@/lib/ui-language";
import { listInvoices } from "../api/invoices.api";
import { adjustDeposit, getDeposit, listDeposits, type DepositDetail, type DepositItem } from "../api/deposits.api";

const key = ["deposits"] as const;

export function DepositsPage() {
  const { t } = useT(); const { locale, can } = useWorkspace(); const qc = useQueryClient();
  const list = useListParams({ sort: "balance", order: "desc" });
  const deposits = useQuery({ queryKey: [...key, list.params], queryFn: () => listDeposits(list.params), placeholderData: keepPreviousData });
  const [viewId, setViewId] = useState<string | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<DepositItem | null>(null);
  const [invoiceId, setInvoiceId] = useState(""); const [amount, setAmount] = useState(""); const [reason, setReason] = useState("");
  const detail = useQuery({ queryKey: [...key, "detail", viewId], queryFn: () => getDeposit(viewId!), enabled: Boolean(viewId) });
  const eligibleInvoices = useQuery({ queryKey: ["invoices", "deposit-adjust", adjustTarget?.agreementId], queryFn: () => listInvoices({ page: 1, pageSize: 100, agreementId: adjustTarget!.agreementId, status: "unpaid", sort: "dueDate", order: "asc" }), enabled: Boolean(adjustTarget) });
  const mutation = useMutation({ mutationFn: () => { if (!adjustTarget) throw new Error("Select a deposit first."); return adjustDeposit(adjustTarget.id, { invoiceId, amount, ...(reason.trim() ? { reason: reason.trim() } : {}) }); }, onSuccess: async () => { toast.success(t("জামানত থেকে invoice-এ সমন্বয় হয়েছে", "Deposit applied to invoice")); setAdjustTarget(null); setInvoiceId(""); setAmount(""); setReason(""); await Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ["invoices"] }), qc.invalidateQueries({ queryKey: ["payments"] })]); }, onError: (error) => toast.error(t("জামানত সমন্বয় হয়নি", "Could not adjust deposit"), { description: error instanceof Error ? error.message : undefined }) });
  const columns: Column<DepositItem>[] = [
    { key: "renter", header: t("ভাড়াটিয়া", "Renter"), cell: (d) => <div><p className="font-medium">{d.renter.fullName}</p><p className="text-xs text-muted-foreground">{d.property.name}</p></div> },
    { key: "agreement", header: t("চুক্তি", "Agreement"), sortKey: "agreementNumber", cell: (d) => d.agreementNumber },
    { key: "agreed", header: t("নির্ধারিত জামানত", "Agreed deposit"), align: "right", cell: (d) => <Money value={d.agreed} locale={locale} /> },
    { key: "balance", header: t("হাতে থাকা", "Held balance"), align: "right", sortKey: "balance", cell: (d) => <Money value={d.balance} locale={locale} /> },
    { key: "actions", header: t("কার্যক্রম", "Actions"), align: "right", cell: (d) => <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setViewId(d.id)}><Eye />{t("বিবরণ", "Details")}</Button>{can("deposit.approve") && Number(d.balance) > 0 ? <Button size="sm" onClick={() => { setAdjustTarget(d); setAmount(d.balance); setInvoiceId(""); setReason(""); }}><Scale />{t("সমন্বয়", "Adjust")}</Button> : null}</div> },
  ];
  const invoices = eligibleInvoices.data?.data ?? [];
  const selectedInvoice = invoices.find((invoice) => invoice.id === invoiceId);
  return <div className="space-y-4"><PageHeader title={t("জামানত", "Deposits")} description={t("নিরাপত্তা জামানতের হাতে থাকা অর্থ ও লেনদেন দেখুন।", "Review held security deposits and their transactions.")} /><div className="flex flex-wrap items-center justify-between gap-3"><div className="rounded-lg border bg-card px-3 py-2 text-sm">{t("মোট হাতে আছে", "Total held")}: <Money value={deposits.data?.meta.totalHeld} locale={locale} /></div><SearchInput value={list.params.search} onChange={(search) => list.update({ search })} placeholder={t("ভাড়াটিয়া বা চুক্তি খুঁজুন…", "Search renter or agreement…")} /></div><DataTable columns={columns} rows={deposits.data?.items} rowKey={(d) => d.id} isLoading={deposits.isLoading} error={deposits.error} onRetry={() => deposits.refetch()} meta={deposits.data?.meta} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.toggleSort} mobileTitle={(d) => <span className="flex justify-between gap-2"><span>{d.renter.fullName}</span><Money value={d.balance} locale={locale} /></span>} empty={<p className="py-10 text-center text-sm text-muted-foreground">{t("কোনো জামানতের তথ্য নেই।", "No deposits found.")}</p>} />
    <Dialog open={Boolean(viewId)} onOpenChange={(open) => { if (!open) setViewId(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{t("জামানতের লেনদেন", "Deposit transactions")}</DialogTitle><DialogDescription>{detail.data?.renter.fullName} · {detail.data?.agreementNumber} · {detail.data?.property.name}</DialogDescription></DialogHeader>{detail.isLoading ? <p>{t("তথ্য আসছে…", "Loading…")}</p> : detail.data ? <><div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3 text-sm"><p>{t("নির্ধারিত", "Agreed")}: <Money value={detail.data.agreed} locale={locale} /></p><p>{t("হাতে আছে", "Balance")}: <Money value={detail.data.balance} locale={locale} /></p></div><div className="space-y-2">{detail.data.transactions.map((txn) => <div key={txn.id} className="flex flex-wrap justify-between gap-2 rounded border p-3 text-sm"><div><p className="font-medium">{t(({ RECEIVED: "জমা", REFUNDED: "ফেরত", FORFEITED: "বাজেয়াপ্ত", ADJUSTED: "সমন্বয়" } as Record<string, string>)[txn.type] ?? txn.type, txn.type)} · {formatDate(txn.createdAt)}</p><p className="text-xs text-muted-foreground">{txn.reason ?? txn.relatedInvoice?.number ?? "—"}</p></div><Money value={txn.amount} locale={locale} /></div>)}</div></> : null}<DialogFooter><Button variant="outline" onClick={() => setViewId(null)}>{t("বন্ধ করুন", "Close")}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={Boolean(adjustTarget)} onOpenChange={(open) => { if (!open && !mutation.isPending) setAdjustTarget(null); }}><DialogContent><DialogHeader><DialogTitle>{t("জামানত থেকে বকেয়া সমন্বয়", "Apply deposit to an invoice")}</DialogTitle><DialogDescription>{adjustTarget?.renter.fullName} · {t("হাতে আছে", "Available")}: <Money value={adjustTarget?.balance} locale={locale} /></DialogDescription></DialogHeader><div className="space-y-4"><div className="space-y-2"><Label htmlFor="deposit-invoice">{t("বকেয়া invoice", "Unpaid invoice")}</Label><select id="deposit-invoice" className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" value={invoiceId} onChange={(event) => { setInvoiceId(event.target.value); setAmount(""); }}><option value="">{eligibleInvoices.isLoading ? t("লোড হচ্ছে…", "Loading…") : t("Invoice বাছুন", "Choose invoice")}</option>{invoices.map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.number} · {formatDate(invoice.dueDate, locale)} · {invoice.balanceDue}</option>)}</select></div><div className="space-y-2"><Label htmlFor="deposit-adjust-amount">{t("সমন্বয়ের পরিমাণ", "Amount to apply")}</Label><Input id="deposit-adjust-amount" type="number" min="0.01" max={Math.min(Number(adjustTarget?.balance ?? 0), Number(selectedInvoice?.balanceDue ?? 0))} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={!selectedInvoice} required /></div><div className="space-y-2"><Label htmlFor="deposit-adjust-reason">{t("কারণ (ঐচ্ছিক)", "Reason (optional)")}</Label><Input id="deposit-adjust-reason" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} /></div></div><DialogFooter><Button variant="outline" onClick={() => setAdjustTarget(null)} disabled={mutation.isPending}>{t("বাতিল", "Cancel")}</Button><Button onClick={() => mutation.mutate()} disabled={mutation.isPending || !invoiceId || !amount || Number(amount) <= 0 || Number(amount) > Math.min(Number(adjustTarget?.balance ?? 0), Number(selectedInvoice?.balanceDue ?? 0))}>{mutation.isPending ? t("সমন্বয় হচ্ছে…", "Applying…") : t("সমন্বয় নিশ্চিত করুন", "Apply deposit")}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
