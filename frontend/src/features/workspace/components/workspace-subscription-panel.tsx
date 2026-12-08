"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Money } from "@/components/common/money";
import { ApiError } from "@/lib/api/api-error";
import { useT } from "@/lib/ui-language";
import { WorkspaceOffersCard } from "./workspace-offers-card";
import { getWorkspaceSubscription, type WorkspacePlatformInvoice } from "../api/workspace-subscription.api";

const queryKey = ["workspace", "subscription"] as const;
const dateLabel = (value: string | null) => value ? new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium", timeZone: "Asia/Dhaka" }).format(new Date(value)) : "\u2014";

export function WorkspaceSubscriptionPanel() {
  const { t } = useT();
  const query = useQuery({ queryKey, queryFn: getWorkspaceSubscription });
  const [selectedInvoice, setSelectedInvoice] = useState<WorkspacePlatformInvoice | null>(null);
  const [downloading, setDownloading] = useState(false);
  const invoiceStatus = (status: WorkspacePlatformInvoice["status"]) => ({
    DRAFT: t("খসড়া", "Draft"), ISSUED: t("ইস্যু করা", "Issued"), PAID: t("পরিশোধিত", "Paid"), VOID: t("বাতিল", "Voided"),
  })[status];
  const subscriptionStatus = (status: string) => ({
    TRIALING: t("ট্রায়াল চলছে", "Trialing"), ACTIVE: t("সক্রিয়", "Active"), PAST_DUE: t("বকেয়া", "Past due"), CANCELLED: t("বাতিল", "Cancelled"),
  } as Record<string, string>)[status] ?? status;
  const currencyLabel = (currency: string) => currency === "BDT" ? t("টাকা", "BDT") : currency;
  const entitlementLabels: Record<string, string> = {
    max_properties: t("সম্পত্তি", "Properties"), max_spaces: t("জায়গা", "Spaces"), max_staff_users: t("স্টাফ ব্যবহারকারী", "Staff users"),
    sms_monthly: t("মাসিক SMS", "SMS per month"), custom_domain: t("কাস্টম ডোমেইন", "Custom domain"), data_import: t("ডেটা ইমপোর্ট", "Data import"), ai_assistant: t("AI সহকারী", "AI assistant"),
  };
  const errorLabel = query.error instanceof ApiError ? query.error.message : t("ওয়ার্কস্পেস বিলিংয়ের তথ্য আনা যায়নি।", "Could not load workspace billing.");

  async function downloadPdf(invoice: WorkspacePlatformInvoice) {
    const source = document.getElementById("workspace-invoice-print-root");
    if (!source) { toast.error(t("ইনভয়েস PDF তৈরি করা যাচ্ছে না।", "Invoice PDF content is unavailable.")); return; }
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;background:#fff;color:#111;padding:48px;box-sizing:border-box;font-family:'Hind Siliguri',sans-serif";
    const clone = source.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id"); clone.className = ""; clone.style.cssText = "display:block;width:100%;background:#fff;color:#111";
    wrapper.appendChild(clone); document.body.appendChild(wrapper); setDownloading(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
      const canvas = await html2canvas(wrapper, { scale: 2, backgroundColor: "#ffffff" });
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth(); const pageHeight = pdf.internal.pageSize.getHeight();
      const imageHeight = (canvas.height * pageWidth) / canvas.width; const image = canvas.toDataURL("image/jpeg", 0.95);
      let offset = 0;
      do { if (offset > 0) pdf.addPage(); pdf.addImage(image, "JPEG", 0, -offset, pageWidth, imageHeight); offset += pageHeight; } while (offset < imageHeight - 1);
      pdf.save(`${invoice.number}.pdf`); toast.success(t("ইনভয়েস PDF ডাউনলোড হয়েছে।", "Invoice PDF downloaded."));
    } catch {
      toast.error(t("ইনভয়েস PDF ডাউনলোড করা যায়নি।", "Could not download the invoice PDF."));
    } finally { wrapper.remove(); setDownloading(false); }
  }

  if (query.isLoading) return <p className="py-12 text-center text-sm text-muted-foreground">{t("প্যাকেজ ও বিলিংয়ের তথ্য আসছে…", "Loading plan and billing...")}</p>;
  if (query.isError) return <p role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">{errorLabel}</p>;
  const data = query.data!; const plan = data.subscription?.plan;
  const features = [
    ["max_properties", "সম্পত্তি", "Properties"], ["max_spaces", "জায়গা", "Spaces"], ["max_staff_users", "স্টাফ ব্যবহারকারী", "Staff users"],
    ["sms_monthly", "মাসিক SMS", "SMS per month"], ["custom_domain", "কাস্টম ডোমেইন", "Custom domain"], ["data_import", "ডেটা ইমপোর্ট", "Data import"], ["ai_assistant", "AI সহকারী", "AI assistant"],
  ] as const;

  return <div className="space-y-6">
    <div><p className="text-sm font-semibold text-primary">{t("ওয়ার্কস্পেস অ্যাকাউন্ট", "Workspace account")}</p><h1 className="mt-1 font-brand text-3xl">{t("প্যাকেজ ও বিলিং", "Plan & billing")}</h1><p className="mt-2 text-sm text-muted-foreground">{t("আপনার বর্তমান প্যাকেজ দেখুন এবং সাবস্ক্রিপশন ইনভয়েস দেখুন, প্রিন্ট বা ডাউনলোড করুন।", "View your current package and download or print your subscription invoices.")}</p></div>
    <Card>
      <CardHeader><CardTitle>{t("বর্তমান প্যাকেজ", "Current package")}</CardTitle><CardDescription>{data.tenant?.name} · {data.tenant?.slug}</CardDescription></CardHeader>
      <CardContent className="space-y-5">
        {plan && data.subscription ? <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Info label={t("প্যাকেজ", "Plan")} value={plan.nameBn || plan.nameEn} />
            <Info label={t("সাবস্ক্রিপশনের অবস্থা", "Subscription status")} value={subscriptionStatus(data.subscription.status)} />
            <Info label={data.subscription.status === "TRIALING" ? t("ট্রায়াল শেষ হবে", "Trial ends") : t("বর্তমান মেয়াদ শেষ", "Current period ends")} value={dateLabel(data.subscription.status === "TRIALING" ? data.subscription.trialEndsAt : data.subscription.currentPeriodEnd)} />
            <Info label={t("মাসিক প্যাকেজ মূল্য", "Monthly plan price")} value={plan.priceMonthly ? <><Money value={plan.priceMonthly} locale="bn" /> <span className="text-xs text-muted-foreground">{currencyLabel(plan.currency)}</span></> : t("কাস্টম", "Custom")} />
          </div>
          <div><h2 className="mb-2 text-sm font-semibold">{t("প্যাকেজের সুবিধাসমূহ", "Package features")}</h2><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([key, bn, en]) => { const item = plan.planEntitlementsByPlan.find((entry) => entry.key === key); if (!item) return null; const value = item.isUnlimited ? t("সীমাহীন", "Unlimited") : item.valueInt !== null ? item.valueInt : item.valueBool ? t("অন্তর্ভুক্ত", "Included") : t("অন্তর্ভুক্ত নয়", "Not included"); return <div key={item.key} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"><span>{entitlementLabels[item.key] ?? t(bn, en)}</span><span className="font-medium">{value}</span></div>; })}
          </div></div>
        </> : <p className="text-sm text-muted-foreground">{t("এই ওয়ার্কস্পেসের কোনো সক্রিয় সাবস্ক্রিপশন নেই।", "No subscription is currently available for this workspace.")}</p>}
      </CardContent>
    </Card>
    <WorkspaceOffersCard offers={data.offers} />
    <Card>
      <CardHeader><CardTitle>{t("সাবস্ক্রিপশন ইনভয়েস", "Subscription invoices")}</CardTitle><CardDescription>{t("আপনার ওয়ার্কস্পেসের প্ল্যাটফর্ম প্যাকেজ বিলিংয়ের ইতিহাস।", "Your workspace's platform subscription billing history.")}</CardDescription></CardHeader>
      <CardContent>{data.invoices.length ? <div className="overflow-x-auto"><table className="w-full min-w-[48rem] text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="px-3 py-2 font-medium">{t("ইনভয়েস", "Invoice")}</th><th className="px-3 py-2 font-medium">{t("বিলিংয়ের সময়কাল", "Billing period")}</th><th className="px-3 py-2 text-right font-medium">{t("পরিমাণ", "Amount")}</th><th className="px-3 py-2 font-medium">{t("পরিশোধের শেষ তারিখ", "Due date")}</th><th className="px-3 py-2 font-medium">{t("অবস্থা", "Status")}</th><th className="px-3 py-2 text-right font-medium">{t("কার্যক্রম", "Actions")}</th></tr></thead><tbody>{data.invoices.map((invoice) => <tr key={invoice.id} className="border-b last:border-0"><td className="px-3 py-3 font-mono text-xs">{invoice.number}</td><td className="px-3 py-3 text-xs">{dateLabel(invoice.periodStart)} – {dateLabel(invoice.periodEnd)}</td><td className="px-3 py-3 text-right"><Money value={invoice.amount} locale="bn" />{Number(invoice.discountAmount) > 0 ? <span className="block text-xs text-muted-foreground"><s><Money value={invoice.subtotal} locale="bn" /></s> · {invoice.offerName ?? t("ছাড়", "Discount")}</span> : null}</td><td className="px-3 py-3 text-xs">{dateLabel(invoice.dueDate)}</td><td className="px-3 py-3">{invoiceStatus(invoice.status)}</td><td className="px-3 py-3 text-right"><Button size="sm" variant="outline" onClick={() => setSelectedInvoice(invoice)}><Eye className="size-4" />{t("দেখুন", "View")}</Button></td></tr>)}</tbody></table></div> : <p className="py-8 text-center text-sm text-muted-foreground">{t("এখনো কোনো সাবস্ক্রিপশন ইনভয়েস নেই।", "No subscription invoices yet.")}</p>}</CardContent>
    </Card>
    <Dialog open={Boolean(selectedInvoice)} onOpenChange={(open) => { if (!open) setSelectedInvoice(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{t("ইনভয়েসের বিবরণ", "Invoice details")}</DialogTitle><DialogDescription>{selectedInvoice?.number} · {data.tenant?.name}</DialogDescription></DialogHeader>
        {selectedInvoice ? <div className="space-y-4"><dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-sm"><dt className="text-muted-foreground">{t("অবস্থা", "Status")}</dt><dd>{invoiceStatus(selectedInvoice.status)}</dd><dt className="text-muted-foreground">{t("বিলিংয়ের সময়কাল", "Billing period")}</dt><dd>{dateLabel(selectedInvoice.periodStart)} – {dateLabel(selectedInvoice.periodEnd)}</dd><dt className="text-muted-foreground">{t("পরিশোধের শেষ তারিখ", "Due date")}</dt><dd>{dateLabel(selectedInvoice.dueDate)}</dd>{Number(selectedInvoice.discountAmount) > 0 ? <><dt className="text-muted-foreground">{t("মূল দাম", "List price")}</dt><dd><Money value={selectedInvoice.subtotal} locale="bn" /> {currencyLabel(selectedInvoice.currency)}</dd><dt className="text-muted-foreground">{t("ছাড়", "Discount")}{selectedInvoice.offerName ? ` (${selectedInvoice.offerName}${selectedInvoice.offerCode ? ` · ${selectedInvoice.offerCode}` : ""})` : ""}</dt><dd>− <Money value={selectedInvoice.discountAmount} locale="bn" /> {currencyLabel(selectedInvoice.currency)}</dd></> : null}<dt className="text-muted-foreground">{Number(selectedInvoice.discountAmount) > 0 ? t("পরিশোধযোগ্য", "Total payable") : t("পরিমাণ", "Amount")}</dt><dd className="font-semibold"><Money value={selectedInvoice.amount} locale="bn" /> {currencyLabel(selectedInvoice.currency)}</dd></dl>{selectedInvoice.platformPaymentsByPlatformInvoice.map((payment) => <section key={payment.id} className="border-t pt-3 text-sm"><h3 className="mb-2 font-semibold">{t("পেমেন্টের বিবরণ", "Payment details")}</h3><p>{t("পরিশোধের তারিখ", "Paid at")}: {dateLabel(payment.paidAt)}</p><p>{t("মাধ্যম", "Method")}: {payment.method}</p><p>{t("রেফারেন্স", "Reference")}: {payment.reference || "—"}</p><p>{t("পরিশোধিত অর্থ", "Paid amount")}: {currencyLabel(selectedInvoice.currency)} {payment.amount}</p></section>)}</div> : null}
        <DialogFooter><Button type="button" variant="outline" onClick={() => window.print()}><Printer className="size-4" />{t("প্রিন্ট", "Print")}</Button><Button type="button" onClick={() => selectedInvoice && void downloadPdf(selectedInvoice)} disabled={downloading}>{downloading ? t("PDF তৈরি হচ্ছে…", "Preparing PDF...") : <><Download className="size-4" />{t("PDF ডাউনলোড", "Download PDF")}</>}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <div id="workspace-invoice-print-root" className="hidden print:block">{selectedInvoice && data.tenant ? <main className="mx-auto max-w-3xl space-y-8"><header className="flex items-start justify-between border-b-2 border-[#114f4d] pb-5"><div><p className="text-2xl font-bold text-[#114f4d]">Basha Desk</p><p className="text-sm">{t("সম্পত্তি ও ভাড়া ব্যবস্থাপনা", "Property & Rental Management")}</p></div><div className="text-right"><h1 className="text-xl font-bold">{t("সাবস্ক্রিপশন ইনভয়েস", "Subscription invoice")}</h1><p>{selectedInvoice.number}</p></div></header><section className="grid grid-cols-2 gap-6 text-sm"><div><p className="font-semibold">{t("বিল করা হয়েছে", "Bill to")}</p><p>{data.tenant.name}</p><p>{data.tenant.slug}</p></div><div><p className="font-semibold">{t("ইনভয়েসের তথ্য", "Invoice details")}</p><p>{t("অবস্থা", "Status")}: {invoiceStatus(selectedInvoice.status)}</p><p>{t("পরিশোধের শেষ তারিখ", "Due")}: {dateLabel(selectedInvoice.dueDate)}</p></div></section><table className="w-full border-collapse text-sm"><thead><tr><th className="border border-gray-400 p-3 text-left">{t("বিবরণ", "Description")}</th><th className="border border-gray-400 p-3 text-left">{t("বিলিংয়ের সময়কাল", "Billing period")}</th><th className="border border-gray-400 p-3 text-right">{t("পরিমাণ", "Amount")}</th></tr></thead><tbody><tr><td className="border border-gray-400 p-3">{plan?.nameBn ?? t("সাবস্ক্রিপশন", "Subscription")}</td><td className="border border-gray-400 p-3">{dateLabel(selectedInvoice.periodStart)} – {dateLabel(selectedInvoice.periodEnd)}</td><td className="border border-gray-400 p-3 text-right"><Money value={selectedInvoice.subtotal} locale="bn" /> {currencyLabel(selectedInvoice.currency)}</td></tr>{Number(selectedInvoice.discountAmount) > 0 ? <tr><td className="border border-gray-400 p-3" colSpan={2}>{t("ছাড়", "Discount")}{selectedInvoice.offerName ? ` — ${selectedInvoice.offerName}${selectedInvoice.offerCode ? ` (${selectedInvoice.offerCode})` : ""}` : ""}</td><td className="border border-gray-400 p-3 text-right">− <Money value={selectedInvoice.discountAmount} locale="bn" /> {currencyLabel(selectedInvoice.currency)}</td></tr> : null}<tr><td className="border border-gray-400 p-3 font-semibold" colSpan={2}>{t("পরিশোধযোগ্য মোট", "Total payable")}</td><td className="border border-gray-400 p-3 text-right font-semibold"><Money value={selectedInvoice.amount} locale="bn" /> {currencyLabel(selectedInvoice.currency)}</td></tr></tbody></table>{selectedInvoice.platformPaymentsByPlatformInvoice.map((payment) => <section key={payment.id} className="space-y-1 border-t pt-4 text-sm"><h2 className="font-semibold">{t("পরিশোধের রসিদ", "Payment receipt")}</h2><p>{t("পরিশোধিত", "Paid")}: {dateLabel(payment.paidAt)}</p><p>{t("মাধ্যম", "Method")}: {payment.method}</p><p>{t("রেফারেন্স", "Reference")}: {payment.reference || "—"}</p><p>{t("গৃহীত অর্থ", "Amount received")}: {currencyLabel(selectedInvoice.currency)} {payment.amount}</p></section>)}<footer className="border-t pt-4 text-xs text-gray-600">{t("Basha Desk প্ল্যাটফর্ম থেকে তৈরি।", "Generated by Basha Desk.")}</footer></main> : null}</div>
  </div>;
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-semibold">{value}</p></div>;
}
