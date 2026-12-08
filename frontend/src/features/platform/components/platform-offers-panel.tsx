"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, Pencil, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { formatDate } from "@/lib/format";
import { DataTable, type Column } from "@/components/common/data-table";
import { FormField, NativeSelect } from "@/components/common/form-field";
import { Money } from "@/components/common/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  attachOfferToTenant, listAdminPlatformPlans, listOfferRedemptions, listOffers, revokeOfferRedemption, saveOffer, setOfferActive,
  type OfferInput, type OfferStatus, type PlatformOffer,
} from "../api/platform-billing.api";
import { listPlatformTenants } from "../api/platform-tenants.api";

const key = ["platform", "billing", "offers"];
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।";
const statusLabel: Record<OfferStatus, string> = { ACTIVE: "চালু", SCHEDULED: "নির্ধারিত", EXPIRED: "মেয়াদ শেষ", INACTIVE: "বন্ধ" };
const durationLabel = (o: Pick<PlatformOffer, "duration" | "durationMonths">) => o.duration === "ONCE" ? "প্রথম ইনভয়েসে" : o.duration === "MONTHS" ? `প্রথম ${o.durationMonths} মাস` : "সব ইনভয়েসে";
const valueLabel = (o: Pick<PlatformOffer, "type" | "value">) => o.type === "PERCENT" ? `${Number(o.value)}%` : `৳${Number(o.value)}`;
const toLocalInput = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); const pad = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function PlatformOffersPanel() {
  const client = useQueryClient();
  const [editor, setEditor] = useState<PlatformOffer | "new" | null>(null);
  const [viewing, setViewing] = useState<PlatformOffer | null>(null);
  const query = useQuery({ queryKey: key, queryFn: listOffers });
  const toggle = useMutation({
    mutationFn: (o: PlatformOffer) => setOfferActive(o.id, !o.isActive),
    onSuccess: async () => { toast.success("অফারের অবস্থা বদলেছে"); await client.invalidateQueries({ queryKey: key }); },
    onError: (error) => toast.error("কাজটি সম্পন্ন হয়নি", { description: errorText(error) }),
  });
  const columns = useMemo<Column<PlatformOffer>[]>(() => [
    { key: "name", header: "অফার", cell: (o) => <span><span className="block font-medium">{o.name}</span><span className="text-xs text-muted-foreground">{o.code ? <span className="font-mono">{o.code}</span> : null}{o.code && o.autoApply ? " · " : ""}{o.autoApply ? "স্বয়ংক্রিয়" : ""}</span></span> },
    { key: "discount", header: "ছাড়", cell: (o) => <span><span className="block font-semibold">{valueLabel(o)}</span><span className="text-xs text-muted-foreground">{durationLabel(o)}</span></span> },
    { key: "plans", header: "প্যাকেজ", cell: (o) => <span className="text-xs">{o.plans.length ? o.plans.map((p) => p.nameBn || p.nameEn).join(", ") : "সব প্যাকেজ"}</span> },
    { key: "validity", header: "সময়সীমা", cell: (o) => <span className="whitespace-nowrap text-xs">{formatDate(o.startsAt, "en")} – {o.endsAt ? formatDate(o.endsAt, "en") : "সীমাহীন"}</span> },
    { key: "usage", header: "ব্যবহার", cell: (o) => <span className="text-xs"><span className="block">{o.redemptionCount}{o.maxRedemptions ? ` / ${o.maxRedemptions}` : ""} জন</span><span className="text-muted-foreground">ছাড় দেওয়া: <Money value={o.discountGiven} locale="en" /></span></span> },
    { key: "revenue", header: "নিট আয়", align: "right", cell: (o) => <span className="text-xs"><Money value={o.netRevenue} locale="en" /><span className="block text-muted-foreground">{o.paidInvoices} টি পরিশোধিত</span></span> },
    { key: "status", header: "অবস্থা", cell: (o) => <Badge variant={o.status === "ACTIVE" ? "secondary" : "outline"}>{statusLabel[o.status]}</Badge> },
    { key: "actions", header: "কার্যক্রম", align: "right", cell: (o) => <div className="flex flex-wrap items-center justify-end gap-2">
      <Button size="sm" variant="outline" onClick={() => setViewing(o)}><Users className="size-4" />ব্যবহারকারী</Button>
      <Button size="sm" variant="outline" onClick={() => setEditor(o)}><Pencil className="size-4" />সম্পাদনা</Button>
      <Button size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(o)}>{o.isActive ? <><Ban className="size-4" />বন্ধ করুন</> : <><CheckCircle2 className="size-4" />চালু করুন</>}</Button>
    </div> },
  ], [toggle]);

  return <div className="space-y-5">
    <Card><CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle>অফার ও ক্যাম্পেইন</CardTitle><CardDescription className="mt-1">প্যাকেজের মূল দাম না বদলে ছাড় দিন। অফার বন্ধ হলে নতুন ইনভয়েসে ছাড় আর প্রযোজ্য হয় না।</CardDescription></div><Button onClick={() => setEditor("new")}><Plus /> নতুন অফার</Button></CardHeader></Card>
    <DataTable columns={columns} rows={query.data} rowKey={(o) => o.id} isLoading={query.isLoading} error={query.error} onRetry={() => { void query.refetch(); }} mobileTitle={(o) => o.name} empty={<div className="px-6 py-12 text-center"><p className="font-medium">কোনো অফার নেই</p><p className="mt-1 text-sm text-muted-foreground">প্রথম ক্যাম্পেইন তৈরি করুন।</p></div>} />
    {editor !== null ? <OfferDialog key={editor === "new" ? "new" : editor.id} offer={editor === "new" ? null : editor} onClose={() => setEditor(null)} onSaved={async () => { await client.invalidateQueries({ queryKey: key }); }} /> : null}
    <RedemptionsDialog offer={viewing} onClose={() => setViewing(null)} />
  </div>;
}

function OfferDialog({ offer, onClose, onSaved }: { offer: PlatformOffer | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const plans = useQuery({ queryKey: ["platform", "billing", "plans-for-offers"], queryFn: listAdminPlatformPlans });
  const used = (offer?.redemptionCount ?? 0) > 0;
  const [f, setF] = useState(() => ({
    name: offer?.name ?? "", description: offer?.description ?? "", code: offer?.code ?? "", type: offer?.type ?? "PERCENT" as OfferInput["type"], value: offer ? String(Number(offer.value)) : "",
    duration: offer?.duration ?? "ONCE" as OfferInput["duration"], durationMonths: offer?.durationMonths ? String(offer.durationMonths) : "3", autoApply: offer?.autoApply ?? false,
    startsAt: toLocalInput(offer?.startsAt ?? new Date().toISOString()), endsAt: toLocalInput(offer?.endsAt ?? null), maxRedemptions: offer?.maxRedemptions ? String(offer.maxRedemptions) : "",
    perTenantLimit: String(offer?.perTenantLimit ?? 1), isActive: offer?.isActive ?? true, planIds: offer?.planIds ?? [] as string[],
  }));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((cur) => ({ ...cur, [k]: v }));
  const input = (): OfferInput => ({
    name: f.name.trim(), description: f.description.trim() || null, code: f.code.trim() || null, type: f.type, value: Number(f.value), duration: f.duration,
    durationMonths: f.duration === "MONTHS" ? Number(f.durationMonths) : null, autoApply: f.autoApply, startsAt: new Date(f.startsAt).toISOString(),
    endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null, maxRedemptions: f.maxRedemptions ? Number(f.maxRedemptions) : null,
    perTenantLimit: Number(f.perTenantLimit) || 1, isActive: f.isActive, planIds: f.planIds,
  });
  const save = useMutation({
    mutationFn: () => saveOffer(offer?.id ?? null, input()),
    onSuccess: async () => { toast.success(offer ? "অফার হালনাগাদ হয়েছে" : "অফার তৈরি হয়েছে"); await onSaved(); onClose(); },
    onError: (error) => toast.error("অফার সংরক্ষণ হয়নি", { description: errorText(error) }),
  });
  const valid = f.name.trim().length >= 2 && Number(f.value) > 0 && (f.type !== "PERCENT" || Number(f.value) <= 100) && Boolean(f.startsAt) && (f.autoApply || f.code.trim().length >= 3) && (f.duration !== "MONTHS" || Number(f.durationMonths) >= 1);
  const submit = (event: FormEvent) => { event.preventDefault(); if (valid) save.mutate(); };
  const togglePlan = (id: string) => set("planIds", f.planIds.includes(id) ? f.planIds.filter((p) => p !== id) : [...f.planIds, id]);

  return <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
    <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{offer ? "অফার সম্পাদনা" : "নতুন অফার"}</DialogTitle><DialogDescription>{used ? "ব্যবহার শুরু হয়ে গেছে — ছাড়ের ধরন, পরিমাণ, মেয়াদ ও কোড বদলানো যাবে না।" : "ছাড়ের শর্ত ঠিক করুন। প্যাকেজের মূল দাম অপরিবর্তিত থাকবে।"}</DialogDescription></DialogHeader>
      <form id="offer-form" onSubmit={submit} className="space-y-4">
        <FormField id="offer-name" label="অফারের নাম" required><Input id="offer-name" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={100} placeholder="যেমন: ঈদ অফার ২০২৭" required /></FormField>
        <FormField id="offer-desc" label="বিবরণ (ঐচ্ছিক)"><Input id="offer-desc" value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={500} /></FormField>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="offer-type" label="ছাড়ের ধরন" required><NativeSelect id="offer-type" value={f.type} disabled={used} onChange={(e) => set("type", e.target.value as OfferInput["type"])}><option value="PERCENT">শতকরা (%)</option><option value="FIXED">নির্দিষ্ট টাকা</option></NativeSelect></FormField>
          <FormField id="offer-value" label={f.type === "PERCENT" ? "ছাড় (%)" : "ছাড় (টাকা)"} required><Input id="offer-value" type="number" min="0.01" max={f.type === "PERCENT" ? 100 : undefined} step="0.01" value={f.value} disabled={used} onChange={(e) => set("value", e.target.value)} required /></FormField>
          <FormField id="offer-duration" label="কতদিন প্রযোজ্য" required><NativeSelect id="offer-duration" value={f.duration} disabled={used} onChange={(e) => set("duration", e.target.value as OfferInput["duration"])}><option value="ONCE">শুধু প্রথম ইনভয়েসে</option><option value="MONTHS">প্রথম কয়েক মাস</option><option value="FOREVER">সব ইনভয়েসে</option></NativeSelect></FormField>
        </div>
        {f.duration === "MONTHS" ? <FormField id="offer-months" label="কত মাস" required><Input id="offer-months" type="number" min={1} max={60} value={f.durationMonths} disabled={used} onChange={(e) => set("durationMonths", e.target.value)} required /></FormField> : null}
        <p className="-mt-2 text-xs text-muted-foreground">{f.type === "FIXED" ? (f.duration === "ONCE" ? "নির্দিষ্ট টাকা পুরো ইনভয়েসে একবার বাদ যাবে।" : "নির্দিষ্ট টাকা প্রতিটি ছাড়যোগ্য মাসে বাদ যাবে।") : "শতকরা ছাড় ইনভয়েসের ছাড়যোগ্য মাসগুলোর দামের উপর হিসাব হবে।"} ছাড় কখনও ইনভয়েসের মোটের বেশি হবে না।</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="offer-code" label={`প্রোমো কোড${f.autoApply ? " (ঐচ্ছিক)" : ""}`} required={!f.autoApply}><Input id="offer-code" value={f.code} disabled={used} onChange={(e) => set("code", e.target.value.toUpperCase())} maxLength={40} placeholder="EID30" className="font-mono" autoComplete="off" /></FormField>
          <FormField id="offer-limit" label="প্রতি ওয়ার্কস্পেস সর্বোচ্চ কতবার"><Input id="offer-limit" type="number" min={1} max={20} value={f.perTenantLimit} onChange={(e) => set("perTenantLimit", e.target.value)} /></FormField>
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={f.autoApply} onChange={(e) => set("autoApply", e.target.checked)} className="mt-0.5 size-4" /><span><span className="font-medium">স্বয়ংক্রিয়ভাবে প্রযোজ্য</span><span className="block text-xs text-muted-foreground">চালু থাকলে কোড ছাড়াই যোগ্য সব ওয়ার্কস্পেস পরের ইনভয়েসে ছাড় পাবে।</span></span></label>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="offer-start" label="শুরু" required><Input id="offer-start" type="datetime-local" value={f.startsAt} onChange={(e) => set("startsAt", e.target.value)} required /></FormField>
          <FormField id="offer-end" label="শেষ (ঐচ্ছিক)"><Input id="offer-end" type="datetime-local" value={f.endsAt} onChange={(e) => set("endsAt", e.target.value)} /></FormField>
          <FormField id="offer-max" label="মোট সর্বোচ্চ ব্যবহারকারী"><Input id="offer-max" type="number" min={1} value={f.maxRedemptions} onChange={(e) => set("maxRedemptions", e.target.value)} placeholder="সীমাহীন" /></FormField>
        </div>
        <fieldset className="space-y-2"><legend className="text-sm font-medium">কোন প্যাকেজে প্রযোজ্য</legend><p className="text-xs text-muted-foreground">কিছু না বাছলে সব প্যাকেজে প্রযোজ্য।</p>
          <div className="flex flex-wrap gap-2">{plans.data?.map((p) => <label key={p.id} className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${f.planIds.includes(p.id) ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"}`}><input type="checkbox" className="sr-only" checked={f.planIds.includes(p.id)} onChange={() => togglePlan(p.id)} />{p.nameBn || p.nameEn}</label>)}{plans.isLoading ? <span className="text-xs text-muted-foreground">প্যাকেজ লোড হচ্ছে…</span> : null}</div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.isActive} onChange={(e) => set("isActive", e.target.checked)} className="size-4" /> অফারটি চালু</label>
      </form>
      <DialogFooter><Button variant="outline" onClick={onClose} disabled={save.isPending}>বাতিল</Button><Button type="submit" form="offer-form" disabled={!valid || save.isPending}>{save.isPending ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function RedemptionsDialog({ offer, onClose }: { offer: PlatformOffer | null; onClose: () => void }) {
  const client = useQueryClient();
  const [tenantId, setTenantId] = useState("");
  const rows = useQuery({ queryKey: [...key, "redemptions", offer?.id], queryFn: () => listOfferRedemptions(offer!.id), enabled: !!offer });
  const tenants = useQuery({ queryKey: ["platform", "billing", "billable-tenants"], queryFn: () => listPlatformTenants({ page: 1, pageSize: 100 }), enabled: !!offer });
  const refresh = async () => { await client.invalidateQueries({ queryKey: key }); };
  const revoke = useMutation({ mutationFn: revokeOfferRedemption, onSuccess: async () => { toast.success("ব্যবহার বাতিল হয়েছে"); await refresh(); }, onError: (e) => toast.error("কাজটি সম্পন্ন হয়নি", { description: errorText(e) }) });
  const attach = useMutation({ mutationFn: () => attachOfferToTenant(tenantId, offer!.id), onSuccess: async () => { toast.success("অফার যুক্ত হয়েছে — পরের ইনভয়েসে ছাড় পাবে"); setTenantId(""); await refresh(); }, onError: (e) => toast.error("অফার যুক্ত হয়নি", { description: errorText(e) }) });
  const live = (tenants.data?.data ?? []).filter((t) => t.subscription && ["TRIALING", "ACTIVE", "PAST_DUE"].includes(t.subscription.status));
  return <Dialog open={!!offer} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>অফার ব্যবহারকারী</DialogTitle><DialogDescription>{offer ? `${offer.name} · ${valueLabel(offer)} ${durationLabel(offer)}` : ""}</DialogDescription></DialogHeader>
      <div className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-end">
        <div className="flex-1"><label htmlFor="attach-tenant" className="text-sm font-medium">ওয়ার্কস্পেসে সরাসরি যুক্ত করুন</label><NativeSelect id="attach-tenant" value={tenantId} onChange={(e) => setTenantId(e.target.value)}><option value="">ওয়ার্কস্পেস বেছে নিন</option>{live.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></div>
        <Button onClick={() => attach.mutate()} disabled={!tenantId || attach.isPending}>{attach.isPending ? "যুক্ত হচ্ছে…" : "যুক্ত করুন"}</Button>
      </div>
      <div className="space-y-2">
        {rows.isLoading ? <p className="text-sm text-muted-foreground">লোড হচ্ছে…</p> : null}
        {rows.data?.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">এখনও কেউ এই অফার নেয়নি।</p> : null}
        {rows.data?.map((r) => <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
          <div><p className="font-medium">{r.tenant.name} <span className="text-xs text-muted-foreground">({r.tenant.slug})</span></p><p className="text-xs text-muted-foreground">{r.source === "AUTO" ? "স্বয়ংক্রিয়" : r.source === "CODE" ? "কোড দিয়ে" : "অ্যাডমিন"} · {formatDate(r.createdAt, "en")} · {r.monthsUsed} মাসে ছাড় <Money value={r.discountTotal} locale="en" /></p></div>
          <div className="flex items-center gap-2"><Badge variant={r.status === "ACTIVE" ? "secondary" : "outline"}>{r.status === "ACTIVE" ? "চলমান" : r.status === "EXHAUSTED" ? "শেষ" : "বাতিল"}</Badge>{r.status === "ACTIVE" ? <Button size="sm" variant="outline" disabled={revoke.isPending} onClick={() => revoke.mutate(r.id)}>বাতিল করুন</Button> : null}</div>
        </div>)}
      </div>
    </DialogContent>
  </Dialog>;
}
