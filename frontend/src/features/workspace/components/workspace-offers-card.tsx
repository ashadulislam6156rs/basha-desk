"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Gift, Tag } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { formatNumber } from "@/lib/format";
import { useT } from "@/lib/ui-language";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { redeemPromoCode, type WorkspaceSubscriptionInfo } from "../api/workspace-subscription.api";

type OfferLike = { type: "PERCENT" | "FIXED"; value: string; duration: "ONCE" | "MONTHS" | "FOREVER"; durationMonths: number | null };

/** "২০% ছাড় · প্রথম ৩ মাস" ধাঁচের সংক্ষিপ্ত বর্ণনা */
export function useOfferText() {
  const { t } = useT();
  return (offer: OfferLike) => {
    const value = Number(offer.value);
    const amount = offer.type === "PERCENT" ? `${formatNumber(value)}%` : `৳${formatNumber(value)}`;
    const when = offer.duration === "ONCE" ? t("প্রথম ইনভয়েসে", "on the first invoice")
      : offer.duration === "MONTHS" ? t(`প্রথম ${formatNumber(offer.durationMonths ?? 0)} মাস`, `first ${offer.durationMonths} months`)
      : t("সব ইনভয়েসে", "on every invoice");
    return `${amount} ${t("ছাড়", "off")} · ${when}`;
  };
}

export function WorkspaceOffersCard({ offers, isOwner = true }: { offers: WorkspaceSubscriptionInfo["offers"]; isOwner?: boolean }) {
  const { t } = useT();
  const client = useQueryClient();
  const offerText = useOfferText();
  const [code, setCode] = useState("");
  const redeem = useMutation({
    mutationFn: () => redeemPromoCode(code.trim()),
    onSuccess: async (offer) => { toast.success(t(`"${offer.name}" অফার যুক্ত হয়েছে`, `"${offer.name}" offer added`), { description: t("পরের ইনভয়েসে ছাড় প্রযোজ্য হবে।", "The discount applies to your next invoice.") }); setCode(""); await client.invalidateQueries({ queryKey: ["workspace", "subscription"] }); },
    onError: (error) => toast.error(t("কোডটি প্রয়োগ হয়নি", "Could not apply the code"), { description: error instanceof ApiError ? error.message : t("আবার চেষ্টা করুন।", "Please try again.") }),
  });
  const submit = (event: FormEvent) => { event.preventDefault(); if (code.trim().length >= 3) redeem.mutate(); };
  const all = [...offers.applied.map((o) => ({ ...o, state: o.status === "EXHAUSTED" ? "used" : "applied" as const })), ...offers.available.map((o) => ({ ...o, state: "available" as const }))];

  return <Card>
    <CardHeader><CardTitle className="flex items-center gap-2"><Gift className="size-5 text-primary" />{t("অফার ও প্রোমো কোড", "Offers & promo code")}</CardTitle><CardDescription>{t("আপনার প্যাকেজে প্রযোজ্য ছাড়। ছাড় পরের ইনভয়েসে স্বয়ংক্রিয়ভাবে হিসাব হয়।", "Discounts available for your plan. They are applied automatically to your next invoice.")}</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      {all.length === 0 ? <p className="text-sm text-muted-foreground">{t("এখন কোনো অফার চালু নেই।", "No offers are active right now.")}</p> : <ul className="space-y-2">
        {all.map((o) => <li key={`${o.state}-${o.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
          <div><p className="flex items-center gap-1.5 font-semibold"><Tag aria-hidden="true" className="size-4 text-primary" />{o.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{offerText(o)}{o.endsAt ? ` · ${t("শেষ", "until")} ${new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium", timeZone: "Asia/Dhaka" }).format(new Date(o.endsAt))}` : ""}</p></div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${o.state === "used" ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>{o.state === "applied" ? t("প্রয়োগ হবে", "Will apply") : o.state === "used" ? t("ব্যবহৃত", "Used") : t("স্বয়ংক্রিয়", "Automatic")}</span>
        </li>)}
      </ul>}
      {isOwner ? <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={40} placeholder={t("প্রোমো কোড লিখুন (যেমন EID30)", "Enter promo code (e.g. EID30)")} aria-label={t("প্রোমো কোড", "Promo code")} className="sm:max-w-xs" autoComplete="off" />
        <Button type="submit" disabled={redeem.isPending || code.trim().length < 3}>{redeem.isPending ? t("যাচাই হচ্ছে…", "Checking…") : t("কোড প্রয়োগ করুন", "Apply code")}</Button>
      </form> : null}
    </CardContent>
  </Card>;
}
