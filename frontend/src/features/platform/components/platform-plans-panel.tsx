"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/common/form-field";
import { Money } from "@/components/common/money";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listAdminPlatformPlans, savePlatformPlan, type PlatformPlan, type PlatformPlanInput, type PlanEntitlement } from "../api/platform-billing.api";

const queryKey = ["platform", "billing", "plans"];
const entitlementMeta: Array<{ key: PlanEntitlement["key"]; label: string; kind: "limit" | "feature" }> = [
  { key: "max_properties", label: "Properties", kind: "limit" }, { key: "max_spaces", label: "Spaces", kind: "limit" },
  { key: "max_staff_users", label: "Staff users", kind: "limit" }, { key: "sms_monthly", label: "SMS per month", kind: "limit" },
  { key: "custom_domain", label: "Custom domain", kind: "feature" }, { key: "data_import", label: "Data import", kind: "feature" },
  { key: "ai_assistant", label: "AI assistant", kind: "feature" },
];
const blankEntitlements = (): PlanEntitlement[] => entitlementMeta.map(({ key, kind }) => ({ key, valueInt: kind === "limit" ? 0 : null, valueBool: kind === "feature" ? false : null, isUnlimited: false }));
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "Plan সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।";

export function PlatformPlansPanel() {
  const client = useQueryClient();
  const query = useQuery({ queryKey, queryFn: listAdminPlatformPlans });
  const [editing, setEditing] = useState<PlatformPlan | "new" | null>(null);
  const mutation = useMutation({ mutationFn: ({ id, input }: { id: string | null; input: PlatformPlanInput }) => savePlatformPlan(id, input), onSuccess: async () => { toast.success("Plan সংরক্ষণ হয়েছে"); setEditing(null); await client.invalidateQueries({ queryKey }); await client.invalidateQueries({ queryKey: ["platform", "plans"] }); }, onError: (error) => toast.error("Plan সংরক্ষণ হয়নি", { description: errorText(error) }) });
  return <div className="space-y-4">
    <Card><CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle>Plans & entitlements</CardTitle><CardDescription className="mt-1">নতুন plan তৈরি করুন, মূল্য/সুবিধা সম্পাদনা করুন, অথবা plan আর্কাইভ/পুনরায় চালু করুন। পরিবর্তন existing subscription-এও প্রযোজ্য হবে।</CardDescription></div><Button onClick={() => setEditing("new")}><Plus /> New plan</Button></CardHeader></Card>
    {query.isLoading ? <Card><CardContent className="py-8 text-sm text-muted-foreground">Plans loading…</CardContent></Card> : query.isError ? <Card><CardContent className="py-8 text-sm text-destructive">{errorText(query.error)} <Button variant="outline" size="sm" onClick={() => { void query.refetch(); }}>Retry</Button></CardContent></Card> : <div className="grid gap-4 xl:grid-cols-2">{query.data?.map((plan) => <Card key={plan.id} className={!plan.isActive ? "opacity-75" : undefined}><CardHeader className="flex flex-row items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><CardTitle>{plan.nameEn}</CardTitle><span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">{plan.code}</span><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${plan.isActive ? "bg-status-success-bg text-status-success-fg" : "bg-status-neutral-bg text-status-neutral-fg"}`}>{plan.isActive ? "Active" : "Archived"}</span></div><CardDescription className="mt-1">{plan.nameBn} · {plan.priceMonthly == null ? "Custom pricing" : <Money value={plan.priceMonthly} locale="en" />} / month</CardDescription></div><Button variant="outline" size="sm" onClick={() => setEditing(plan)}><Pencil /> Edit</Button></CardHeader><CardContent><dl className="grid gap-2 sm:grid-cols-2">{entitlementMeta.map(({ key, label, kind }) => { const item = plan.entitlements.find((e) => e.key === key); const value = kind === "limit" ? item?.isUnlimited ? "Unlimited" : item?.valueInt ?? "—" : item?.valueBool ? "Included" : "Not included"; return <div key={key} className="flex justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>; })}</dl></CardContent></Card>)}</div>}
    <PlanEditor key={editing === "new" ? "new" : editing?.id ?? "closed"} plan={editing} pending={mutation.isPending} onClose={() => setEditing(null)} onSave={(input) => mutation.mutate({ id: editing === "new" ? null : editing?.id ?? null, input })} />
  </div>;
}

function PlanEditor({ plan, pending, onClose, onSave }: { plan: PlatformPlan | "new" | null; pending: boolean; onClose: () => void; onSave: (input: PlatformPlanInput) => void }) {
  const isNew = plan === "new";
  const current = plan && plan !== "new" ? plan : null;
  const [code, setCode] = useState(() => current?.code ?? "");
  const [nameBn, setNameBn] = useState(() => current?.nameBn ?? "");
  const [nameEn, setNameEn] = useState(() => current?.nameEn ?? "");
  const [price, setPrice] = useState(() => current?.priceMonthly == null ? "" : String(current.priceMonthly));
  const [isActive, setIsActive] = useState(() => current?.isActive ?? true);
  const [entitlements, setEntitlements] = useState<PlanEntitlement[]>(() => current ? blankEntitlements().map((item) => current.entitlements.find((value) => value.key === item.key) ?? item) : blankEntitlements());
  const isOpen = Boolean(plan);
  function updateEntitlement(key: PlanEntitlement["key"], update: Partial<PlanEntitlement>) { setEntitlements((items) => items.map((item) => item.key === key ? { ...item, ...update } : item)); }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: PlatformPlanInput = { code: code.trim().toUpperCase(), nameBn: nameBn.trim(), nameEn: nameEn.trim(), priceMonthly: price.trim() ? Number(price) : null, currency: "BDT", isActive, entitlements };
    onSave(input);
  }
  return <Dialog open={isOpen} onOpenChange={(open) => { if (!open && !pending) onClose(); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{isNew ? "Create plan" : `Edit ${current?.nameEn ?? "plan"}`}</DialogTitle><DialogDescription>Entitlement পরিবর্তন ওই plan-এ থাকা সব tenant subscription-এ প্রভাব ফেলবে। Code তৈরির পর স্থায়ী থাকবে।</DialogDescription></DialogHeader><form id="platform-plan-form" className="space-y-5" onSubmit={submit}><div className="grid gap-4 sm:grid-cols-2"><FormField id="plan-code" label="Plan code" required><Input id="plan-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))} disabled={!isNew} pattern="[A-Z][A-Z0-9_]{1,39}" required /></FormField><FormField id="plan-name-en" label="English name" required><Input id="plan-name-en" value={nameEn} onChange={(event) => setNameEn(event.target.value)} minLength={2} maxLength={100} required /></FormField><FormField id="plan-name-bn" label="বাংলা নাম" required><Input id="plan-name-bn" value={nameBn} onChange={(event) => setNameBn(event.target.value)} minLength={2} maxLength={100} required /></FormField><FormField id="plan-price" label="Monthly price (BDT)"><Input id="plan-price" type="number" min="0.01" max="100000000" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="ফাঁকা রাখলে custom pricing" /></FormField></div><div><div className="mb-2 text-sm font-semibold">Entitlements</div><div className="space-y-2">{entitlementMeta.map(({ key, label, kind }) => { const item = entitlements.find((entry) => entry.key === key)!; return <div key={key} className="grid items-center gap-3 rounded-lg border border-border p-3 sm:grid-cols-[minmax(10rem,1fr)_auto_minmax(10rem,0.8fr)]"><span className="text-sm font-medium">{label}</span>{kind === "limit" ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={item.isUnlimited} onChange={(event) => updateEntitlement(key, { isUnlimited: event.target.checked, valueInt: event.target.checked ? null : 0 })} /> Unlimited</label> : <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(item.valueBool)} onChange={(event) => updateEntitlement(key, { valueBool: event.target.checked })} /> Included</label>}{kind === "limit" ? <Input aria-label={`${label} limit`} type="number" min={0} value={item.valueInt ?? ""} disabled={item.isUnlimited} onChange={(event) => updateEntitlement(key, { valueInt: event.target.value === "" ? 0 : Number(event.target.value) })} /> : <span className="text-xs text-muted-foreground">Boolean feature access</span>}</div>; })}</div></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} /> Active and available for new subscriptions</label></form><DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={pending}>Cancel</Button><Button type="submit" form="platform-plan-form" disabled={pending}>{pending ? "Saving…" : isNew ? "Create plan" : "Save changes"}</Button></DialogFooter></DialogContent></Dialog>;
}
