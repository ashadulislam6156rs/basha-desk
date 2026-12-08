"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, NativeSelect } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { createOwnerPasswordResetLink, createOwnerSetupLink, createPlatformTenant, getPlatformTenant, listPlatformPlans, listPlatformTenants, type TenantStatus } from "../api/platform-tenants.api";

const statusLabels: Record<TenantStatus, string> = {
  PROVISIONING: "তৈরি হচ্ছে",
  PROVISION_FAILED: "তৈরি ব্যর্থ",
  READY: "সক্রিয়",
  SUSPENDED: "স্থগিত",
  CANCELLED: "বাতিল",
  ARCHIVED: "আর্কাইভ",
};

function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : "অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।";
}

export function PlatformTenantsPanel() {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"ALL" | TenantStatus>("ALL");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [setupUrl, setSetupUrl] = useState("");
  const tenants = useQuery({ queryKey: ["platform", "tenants", search, status, page], queryFn: () => listPlatformTenants({ search, status: status === "ALL" ? undefined : status, page }) });
  const detail = useQuery({ queryKey: ["platform", "tenant", selectedId], queryFn: () => getPlatformTenant(selectedId!), enabled: Boolean(selectedId) });
  const plans = useQuery({ queryKey: ["platform", "plans"], queryFn: listPlatformPlans, enabled: creating });

  const createMutation = useMutation({
    mutationFn: createPlatformTenant,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["platform", "tenants"] });
      setCreating(false);
      setSelectedId(result.tenant.id);
      setSetupUrl(result.ownerSetup?.setupUrl ?? "");
      toast.success("ওয়ার্কস্পেস তৈরি হয়েছে", { description: `${result.hostname} এখন টেন্যান্ট তালিকায় আছে।` });
    },
    onError: (error) => toast.error("ওয়ার্কস্পেস তৈরি হয়নি", { description: errorMessage(error) }),
  });
  const setupMutation = useMutation({
    mutationFn: createOwnerSetupLink,
    onSuccess: async (result) => {
      setSetupUrl(result.setupUrl);
      await queryClient.invalidateQueries({ queryKey: ["platform", "tenant", selectedId] });
      toast.success("ওনার সেটআপ লিংক তৈরি হয়েছে", { description: "লিংকটি ওনারকে পাঠান।" });
    },
    onError: (error) => toast.error("সেটআপ লিংক তৈরি হয়নি", { description: errorMessage(error) }),
  });
  const resetMutation = useMutation({
    mutationFn: createOwnerPasswordResetLink,
    onSuccess: async (result) => {
      setSetupUrl(result.setupUrl);
      await queryClient.invalidateQueries({ queryKey: ["platform", "tenant", selectedId] });
      toast.success("পাসওয়ার্ড রিসেট লিংক তৈরি হয়েছে", { description: "লিংকটি ওনারকে পাঠান। এটি ১ ঘণ্টা পর মেয়াদোত্তীর্ণ হবে।" });
    },
    onError: (error) => toast.error("রিসেট লিংক তৈরি হয়নি", { description: errorMessage(error) }),
  });

  async function copySetupLink() {
    try {
      await navigator.clipboard.writeText(setupUrl);
      toast.success("সেটআপ লিংক কপি হয়েছে");
    } catch {
      toast.error("কপি করা যায়নি", { description: "লিংকটি সিলেক্ট করে কপি করুন।" });
    }
  }

  if (creating) {
    return (
      <CreateTenantForm
        plans={plans.data ?? []}
        plansLoading={plans.isLoading}
        submitting={createMutation.isPending}
        onCancel={() => setCreating(false)}
        onSubmit={(input) => createMutation.mutate(input)}
      />
    );
  }

  return (
    <div className={selectedId ? "grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(19rem,0.8fr)]" : "block"}>
      <Card>
        <CardHeader className="flex flex-col gap-4 border-b sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>টেন্যান্ট ওয়ার্কস্পেস</CardTitle>
            <CardDescription className="mt-1">ক্লায়েন্ট ওয়ার্কস্পেস, সাবস্ক্রিপশন ও ওনার অ্যাকাউন্ট পরিচালনা করুন।</CardDescription>
          </div>
          <Button onClick={() => { setSetupUrl(""); setCreating(true); }}>নতুন ওয়ার্কস্পেস</Button>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }}
          >
            <Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="নাম বা ওয়ার্কস্পেস স্লাগ খুঁজুন" aria-label="টেন্যান্ট খুঁজুন" />
            <NativeSelect aria-label="অবস্থা ফিল্টার" className="sm:w-44" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as "ALL" | TenantStatus); }}>
              <option value="ALL">সব অবস্থা</option>
              {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </NativeSelect>
            <Button type="submit" variant="outline">খুঁজুন</Button>
          </form>

          {tenants.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">ওয়ার্কস্পেস তালিকা আসছে…</p> : null}
          {tenants.isError ? <p role="alert" className="py-8 text-center text-sm text-destructive">{errorMessage(tenants.error)}</p> : null}
          {tenants.data && tenants.data.data.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">কোনো ওয়ার্কস্পেস পাওয়া যায়নি।</p> : null}
          {tenants.data && tenants.data.data.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="text-xs text-muted-foreground"><tr className="border-b"><th className="px-3 py-2 font-medium">ওয়ার্কস্পেস</th><th className="px-3 py-2 font-medium">প্ল্যান</th><th className="px-3 py-2 font-medium">অবস্থা</th><th className="px-3 py-2" /></tr></thead>
                <tbody>
                  {tenants.data.data.map((tenant) => (
                    <tr key={tenant.id} className={`border-b last:border-0 ${selectedId === tenant.id ? "bg-muted/70" : ""}`}>
                      <td className="px-3 py-3"><button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => { setSelectedId(tenant.id); setSetupUrl(""); }}>{tenant.name}</button><p className="mt-0.5 text-xs text-muted-foreground">{tenant.slug}</p></td>
                      <td className="px-3 py-3">{tenant.subscription?.plan.code ?? "—"}</td>
                      <td className="px-3 py-3"><span className="rounded-full bg-muted px-2 py-1 text-xs">{statusLabels[tenant.status]}</span></td>
                      <td className="px-3 py-3 text-right"><Button type="button" size="sm" variant="ghost" onClick={() => { setSelectedId(tenant.id); setSetupUrl(""); }}>বিস্তারিত</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">মোট {tenants.data.meta.total}টি ওয়ার্কস্পেস · পৃষ্ঠা {tenants.data.meta.page}/{Math.max(tenants.data.meta.totalPages, 1)}</p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" disabled={page <= 1 || tenants.isFetching} onClick={() => setPage((current) => Math.max(current - 1, 1))}>আগের পৃষ্ঠা</Button>
                  <Button type="button" size="sm" variant="outline" disabled={!tenants.data.meta.totalPages || page >= tenants.data.meta.totalPages || tenants.isFetching} onClick={() => setPage((current) => current + 1)}>পরের পৃষ্ঠা</Button>
                </div>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {selectedId ? <Card>
        <CardHeader><CardTitle>ওয়ার্কস্পেসের বিবরণ</CardTitle><CardDescription>ওনার সেটআপ ও ডোমেইনের অবস্থা</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {!selectedId ? <p className="text-sm text-muted-foreground">তালিকা থেকে একটি ওয়ার্কস্পেস বেছে নিন।</p> : null}
          {selectedId && detail.isLoading ? <p className="text-sm text-muted-foreground">তথ্য আসছে…</p> : null}
          {selectedId && detail.isError ? <p role="alert" className="text-sm text-destructive">{errorMessage(detail.error)}</p> : null}
          {detail.data ? (
            <>
              <div><p className="font-semibold">{detail.data.tenant.name}</p><p className="text-sm text-muted-foreground">{detail.data.tenant.slug} · {statusLabels[detail.data.tenant.status]}</p></div>
              <div className="space-y-1 text-sm"><p className="text-muted-foreground">প্রাইমারি ডোমেইন</p><p>{detail.data.domains.find((domain) => domain.isPrimary)?.hostname ?? "ডোমেইন নেই"}</p></div>
              <div className="space-y-1 text-sm"><p className="text-muted-foreground">ওনার</p><p>{detail.data.owner?.name ?? "ওনার নেই"}</p><p>{detail.data.owner?.email ?? detail.data.owner?.phone ?? "যোগাযোগের তথ্য নেই"}</p></div>
              <div className="space-y-1 text-sm"><p className="text-muted-foreground">প্ল্যান</p><p>{detail.data.subscription?.plan.nameEn ?? "সাবস্ক্রিপশন নেই"}</p></div>
              {detail.data.owner?.accountSetupPending ? (
                <Button className="w-full" variant="outline" onClick={() => setupMutation.mutate(detail.data!.tenant.id)} disabled={setupMutation.isPending}>
                  {setupMutation.isPending ? "লিংক তৈরি হচ্ছে…" : "ওনার সেটআপ লিংক তৈরি করুন"}
                </Button>
              ) : null}
              {detail.data.owner && !detail.data.owner.accountSetupPending ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">ওনারের পাসওয়ার্ড সেটআপ সম্পন্ন। ভুলে গেলে রিসেট লিংক তৈরি করে ওনারকে পাঠান।</p>
                  <Button className="w-full" variant="outline" onClick={() => resetMutation.mutate(detail.data!.tenant.id)} disabled={resetMutation.isPending}>
                    {resetMutation.isPending ? "রিসেট লিংক তৈরি হচ্ছে…" : "ওনার পাসওয়ার্ড রিসেট লিংক তৈরি করুন"}
                  </Button>
                </div>
              ) : null}
              {setupUrl ? <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3"><p className="text-sm font-medium">ওনারকে এই লিংক পাঠান</p><Input readOnly value={setupUrl} aria-label="ওনার সেটআপ লিংক" /><Button className="w-full" variant="secondary" onClick={copySetupLink}>লিংক কপি করুন</Button></div> : null}
            </>
          ) : null}
        </CardContent>
      </Card> : null}
    </div>
  );
}

function CreateTenantForm({
  plans,
  plansLoading,
  submitting,
  onCancel,
  onSubmit,
}: {
  plans: Awaited<ReturnType<typeof listPlatformPlans>>;
  plansLoading: boolean;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (input: Parameters<typeof createPlatformTenant>[0]) => void;
}) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [planCode, setPlanCode] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [formError, setFormError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ownerEmail.trim() && !ownerPhone.trim()) {
      setFormError("ওনারের ইমেইল অথবা ফোন দিন।");
      return;
    }
    setFormError("");
    onSubmit({ name, slug, planCode, owner: {
      name: ownerName,
      ...(ownerEmail.trim() ? { email: ownerEmail.trim() } : {}),
      ...(ownerPhone.trim() ? { phone: ownerPhone.trim() } : {}),
      ...(ownerPassword ? { password: ownerPassword } : {}),
    } });
  }

  return (
    <Card>
      <CardHeader><CardTitle>নতুন টেন্যান্ট ওয়ার্কস্পেস</CardTitle><CardDescription>ওনারের পাসওয়ার্ড ফাঁকা রাখলে পাসওয়ার্ড সেট করার সেটআপ লিংক তৈরি হবে।</CardDescription></CardHeader>
      <CardContent>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <FormField id="new-tenant-name" label="ওয়ার্কস্পেসের নাম" required><Input id="new-tenant-name" placeholder="যেমন: রহমান ভিলা" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} required /></FormField>
          <FormField id="new-tenant-slug" label="সাবডোমেইন স্লাগ" required><Input id="new-tenant-slug" placeholder="rahman" value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} minLength={3} maxLength={30} pattern="[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]" required /><p className="text-xs text-muted-foreground">{slug || "ওয়ার্কস্পেস"}.bashadesk.com</p></FormField>
          <FormField id="new-tenant-plan" label="প্ল্যান" required><NativeSelect id="new-tenant-plan" value={planCode} onChange={(event) => setPlanCode(event.target.value)} required disabled={plansLoading}><option value="">{plansLoading ? "প্ল্যান আসছে…" : "প্ল্যান বেছে নিন"}</option>{plans.map((plan) => <option key={plan.id} value={plan.code}>{plan.nameBn} ({plan.code})</option>)}</NativeSelect></FormField>
          <FormField id="new-owner-name" label="ওনারের নাম" required><Input id="new-owner-name" placeholder="ওনারের পূর্ণ নাম" value={ownerName} onChange={(event) => setOwnerName(event.target.value)} minLength={2} maxLength={120} required /></FormField>
          <FormField id="new-owner-email" label="ওনারের ইমেইল"><Input id="new-owner-email" type="email" placeholder="owner@example.com" value={ownerEmail} onChange={(event) => setOwnerEmail(event.target.value)} /></FormField>
          <FormField id="new-owner-phone" label="ওনারের ফোন"><Input id="new-owner-phone" type="tel" placeholder="+8801XXXXXXXXX" value={ownerPhone} onChange={(event) => setOwnerPhone(event.target.value)} /></FormField>
          <FormField id="new-owner-password" label="ওনারের পাসওয়ার্ড (ঐচ্ছিক)"><Input id="new-owner-password" type="password" placeholder="ফাঁকা রাখলে সেটআপ লিংক হবে" value={ownerPassword} onChange={(event) => setOwnerPassword(event.target.value)} minLength={12} maxLength={72} /></FormField>
          {formError ? <p role="alert" className="text-sm text-destructive md:col-span-2">{formError}</p> : null}
          <div className="flex justify-end gap-2 md:col-span-2"><Button type="button" variant="outline" onClick={onCancel}>বাতিল</Button><Button type="submit" disabled={submitting || plansLoading || plans.length === 0}>{submitting ? "তৈরি হচ্ছে…" : "ওয়ার্কস্পেস তৈরি করুন"}</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}
