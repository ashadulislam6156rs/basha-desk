"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CircleDollarSign } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/common/data-table";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { SearchInput } from "@/components/common/search-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/common/status-pill";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { useListParams } from "@/hooks/use-list-params";
import { formatDateShort } from "@/lib/format";
import { useT } from "@/lib/ui-language";
import { listPayments, voidPayment, type RecordedPayment } from "../api/payments.api";

const paymentKey = ["payments"] as const;
const methodBn: Record<RecordedPayment["method"], string> = { CASH: "নগদ", BKASH: "বিকাশ", NAGAD: "নগদ (Nagad)", ROCKET: "রকেট", BANK: "ব্যাংক", CARD: "কার্ড", OTHER: "অন্যান্য" };

export function PaymentsPage() {
  const { t } = useT();
  const { locale, can } = useWorkspace();
  const qc = useQueryClient();
  const list = useListParams({ sort: "paidAt", order: "desc" });
  const query = useQuery({ queryKey: [...paymentKey, list.params], queryFn: () => listPayments(list.params), placeholderData: keepPreviousData });
  const [voidTarget, setVoidTarget] = useState<RecordedPayment | null>(null);
  const [reason, setReason] = useState("");
  const mutation = useMutation({ mutationFn: () => { if (!voidTarget) throw new Error("Select a payment."); return voidPayment(voidTarget.id, reason.trim()); }, onSuccess: async () => { toast.success(t("পেমেন্ট বাতিল হয়েছে", "Payment voided")); setVoidTarget(null); setReason(""); await Promise.all([qc.invalidateQueries({ queryKey: paymentKey }), qc.invalidateQueries({ queryKey: ["invoices"] })]); }, onError: (error) => toast.error(t("পেমেন্ট বাতিল হয়নি", "Could not void payment"), { description: error instanceof Error ? error.message : undefined }) });
  const columns: Column<RecordedPayment>[] = [
    { key: "receipt", header: t("রশিদ", "Receipt"), sortKey: "receiptNumber", cell: (p) => <span className="font-mono text-xs">{p.receiptNumber}</span> },
    { key: "renter", header: t("ভাড়াটিয়া", "Renter"), cell: (p) => <div><p className="font-medium">{p.renter.fullName}</p><p className="text-xs text-muted-foreground">{p.property.name}</p></div> },
    { key: "date", header: t("তারিখ", "Date"), sortKey: "paidAt", cell: (p) => formatDateShort(p.paidAt, locale) },
    { key: "method", header: t("মাধ্যম", "Method"), cell: (p) => t(methodBn[p.method], p.method) },
    { key: "amount", header: t("পরিমাণ", "Amount"), align: "right", sortKey: "amount", cell: (p) => <Money value={p.amount} locale={locale} /> },
    { key: "status", header: t("অবস্থা", "Status"), cell: (p) => <StatusPill kind="payment" status={p.status} /> },
    ...(can("payment.void") ? [{ key: "actions", header: t("কার্যক্রম", "Actions"), align: "right" as const, cell: (p: RecordedPayment) => p.status === "RECORDED" ? <Button size="sm" variant="outline" onClick={() => { setVoidTarget(p); setReason(""); }}><Ban />{t("বাতিল", "Void")}</Button> : null }] : []),
  ];

  return <div className="space-y-4"><PageHeader title={t("পেমেন্ট", "Payments")} description={t("ভাড়া আদায়, বরাদ্দ ও রশিদের তালিকা।", "Rent collections, allocations and receipts.")} /><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"><CircleDollarSign className="size-4 text-primary" />{t("মোট রেকর্ডকৃত", "Total recorded")}: <Money value={query.data?.meta.totalRecorded} locale={locale} /></div><SearchInput value={list.params.search} onChange={(search) => list.update({ search })} placeholder={t("রশিদ, রেফারেন্স বা ভাড়াটিয়ার নাম…", "Receipt, reference or renter name…")} /></div><DataTable columns={columns} rows={query.data?.items} rowKey={(p) => p.id} isLoading={query.isLoading} error={query.error} onRetry={() => query.refetch()} meta={query.data?.meta} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.toggleSort} mobileTitle={(p) => <span className="flex justify-between gap-2"><span>{p.renter.fullName}</span><Money value={p.amount} locale={locale} /></span>} empty={<p className="py-10 text-center text-sm text-muted-foreground">{t("এখনো কোনো পেমেন্ট রেকর্ড নেই।", "No payments recorded yet.")}</p>} />
    <Dialog open={Boolean(voidTarget)} onOpenChange={(open) => { if (!open && !mutation.isPending) setVoidTarget(null); }}><DialogContent><DialogHeader><DialogTitle>{t("পেমেন্ট বাতিল করুন", "Void payment")}</DialogTitle><DialogDescription>{voidTarget?.receiptNumber} · {voidTarget?.renter.fullName} · <Money value={voidTarget?.amount} locale={locale} /></DialogDescription></DialogHeader><label className="space-y-2 text-sm font-medium" htmlFor="void-reason">{t("বাতিলের কারণ", "Reason for voiding")}<Input id="void-reason" value={reason} minLength={3} maxLength={300} onChange={(event) => setReason(event.target.value)} required /></label><p className="text-xs text-muted-foreground">{t("এই কাজটি invoice বরাদ্দ উল্টে দেবে এবং হিসাবের reversal তৈরি করবে।", "This reverses invoice allocations and creates an accounting reversal.")}</p><DialogFooter><Button variant="outline" onClick={() => setVoidTarget(null)} disabled={mutation.isPending}>{t("ফিরে যান", "Back")}</Button><Button variant="destructive" onClick={() => mutation.mutate()} disabled={mutation.isPending || reason.trim().length < 3}>{mutation.isPending ? t("বাতিল হচ্ছে…", "Voiding…") : t("পেমেন্ট বাতিল নিশ্চিত করুন", "Confirm void")}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
