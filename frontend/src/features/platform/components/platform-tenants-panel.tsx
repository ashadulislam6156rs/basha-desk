"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, NativeSelect } from "@/components/common/form-field";
import { Pagination } from "@/components/common/pagination";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createOwnerPasswordResetLink, createOwnerSetupLink, createPlatformTenant, getPlatformTenant, listPlatformPlans, listPlatformTenants, checkPlatformTenantSlug, changePlatformTenantPlan, reactivatePlatformTenant, suspendPlatformTenant, type TenantStatus } from "../api/platform-tenants.api";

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
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [setupUrl, setSetupUrl] = useState("");
  const [suspendDialogOpen, setSuspendDialogOpen] = useState(false);
  const [reactivateDialogOpen, setReactivateDialogOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [nextPlanCode, setNextPlanCode] = useState("");
  const tenants = useQuery({ queryKey: ["platform", "tenants", search, status, page], queryFn: () => listPlatformTenants({ search, status: status === "ALL" ? undefined : status, page }) });
  const detail = useQuery({ queryKey: ["platform", "tenant", selectedId], queryFn: () => getPlatformTenant(selectedId!), enabled: Boolean(selectedId) });
  const plans = useQuery({ queryKey: ["platform", "plans"], queryFn: listPlatformPlans, enabled: creating || Boolean(selectedId) });
  useEffect(() => { setNextPlanCode(detail.data?.subscription?.plan.code ?? ""); }, [detail.data]);

  const createMutation = useMutation({
    mutationFn: createPlatformTenant,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["platform", "tenants"] });
      setCreating(false);
      setSelectedId(result.tenant.id);
      setDetailsOpen(true);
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

  const changePlanMutation = useMutation({
    mutationFn: ({ id, planCode }: { id: string; planCode: string }) => changePlatformTenantPlan(id, planCode),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["platform", "tenants"] }),
        queryClient.invalidateQueries({ queryKey: ["platform", "tenant", selectedId] }),
      ]);
      toast.success("Workspace plan updated");
    },
    onError: (error) => toast.error("Could not change workspace plan", { description: errorMessage(error) }),
  });

  const suspendMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => suspendPlatformTenant(id, reason),
    onSuccess: async () => {
      setSuspendDialogOpen(false);
      setSuspendReason("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["platform", "tenants"] }),
        queryClient.invalidateQueries({ queryKey: ["platform", "tenant", selectedId] }),
      ]);
      toast.success("Workspace suspended");
    },
    onError: (error) => toast.error("Could not suspend workspace", { description: errorMessage(error) }),
  });
  const reactivateMutation = useMutation({
    mutationFn: reactivatePlatformTenant,
    onSuccess: async () => {
      setReactivateDialogOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["platform", "tenants"] }),
        queryClient.invalidateQueries({ queryKey: ["platform", "tenant", selectedId] }),
      ]);
      toast.success("Workspace reactivated");
    },
    onError: (error) => toast.error("Could not reactivate workspace", { description: errorMessage(error) }),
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
    <div className="block">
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
                      <td className="px-3 py-3"><button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => { setSelectedId(tenant.id); setSetupUrl(""); setDetailsOpen(true); }}>{tenant.name}</button><p className="mt-0.5 text-xs text-muted-foreground">{tenant.slug}</p></td>
                      <td className="px-3 py-3">{tenant.subscription?.plan.code ?? "—"}</td>
                      <td className="px-3 py-3"><span className="rounded-full bg-muted px-2 py-1 text-xs">{statusLabels[tenant.status]}</span></td>
                      <td className="px-3 py-3 text-right"><Button type="button" size="sm" variant="ghost" onClick={() => { setSelectedId(tenant.id); setSetupUrl(""); setDetailsOpen(true); }}>বিস্তারিত</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination meta={tenants.data.meta} onPageChange={setPage} disabled={tenants.isFetching} className="mt-3 rounded-xl border" />
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={detailsOpen} onOpenChange={(open) => { setDetailsOpen(open); if (!open) setSelectedId(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>ওয়ার্কস্পেসের বিবরণ</DialogTitle><DialogDescription>ওনার সেটআপ ও ডোমেইনের অবস্থা</DialogDescription></DialogHeader>
        <div className="space-y-4">
          {!selectedId ? <p className="text-sm text-muted-foreground">তালিকা থেকে একটি ওয়ার্কস্পেস বেছে নিন।</p> : null}
          {selectedId && detail.isLoading ? <p className="text-sm text-muted-foreground">তথ্য আসছে…</p> : null}
          {selectedId && detail.isError ? <p role="alert" className="text-sm text-destructive">{errorMessage(detail.error)}</p> : null}
          {detail.data ? (
            <>
              <div className="flex flex-wrap gap-2">
                {detail.data.tenant.status === "READY" ? (
                  <Button type="button" variant="destructive" onClick={() => { setSuspendReason(""); setSuspendDialogOpen(true); }}>Suspend workspace</Button>
                ) : null}
                {detail.data.tenant.status === "SUSPENDED" ? (
                  <Button type="button" onClick={() => setReactivateDialogOpen(true)}>Reactivate workspace</Button>
                ) : null}
              </div>
              {detail.data.tenant.statusReason ? <p className="rounded-md bg-muted p-3 text-sm"><span className="font-medium">Status reason:</span> {detail.data.tenant.statusReason}</p> : null}
              <div><p className="font-semibold">{detail.data.tenant.name}</p><p className="text-sm text-muted-foreground">{detail.data.tenant.slug} · {statusLabels[detail.data.tenant.status]}</p></div>
              <div className="space-y-1 text-sm"><p className="text-muted-foreground">প্রাইমারি ডোমেইন</p><p>{detail.data.domains.find((domain) => domain.isPrimary)?.hostname ?? "ডোমেইন নেই"}</p></div>
              <div className="space-y-1 text-sm"><p className="text-muted-foreground">ওনার</p><p>{detail.data.owner?.name ?? "ওনার নেই"}</p><p>{detail.data.owner?.email ?? detail.data.owner?.phone ?? "যোগাযোগের তথ্য নেই"}</p></div>
              <div className="space-y-2 text-sm">
                <p className="text-muted-foreground">Current plan</p>
                <p>{detail.data.subscription?.plan.nameEn ?? "No active subscription"}</p>
                {detail.data.subscription ? (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <NativeSelect aria-label="New tenant plan" value={nextPlanCode} onChange={(event) => setNextPlanCode(event.target.value)} disabled={plans.isLoading || changePlanMutation.isPending}>
                      {plans.data?.map((plan) => <option key={plan.id} value={plan.code}>{plan.nameBn} ({plan.code})</option>)}
                    </NativeSelect>
                    <Button type="button" variant="outline" disabled={!nextPlanCode || nextPlanCode === detail.data.subscription.plan.code || changePlanMutation.isPending} onClick={() => selectedId && changePlanMutation.mutate({ id: selectedId, planCode: nextPlanCode })}>
                      {changePlanMutation.isPending ? "Updating..." : "Change plan"}
                    </Button>
                  </div>
                ) : null}
                <p className="text-xs text-muted-foreground">Plan limits apply immediately. A downgrade is blocked if current usage exceeds the new plan.</p>
              </div>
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
        </div></DialogContent></Dialog>
      <Dialog open={suspendDialogOpen} onOpenChange={(open) => { if (!suspendMutation.isPending) setSuspendDialogOpen(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspend workspace</DialogTitle>
            <DialogDescription>Suspending revokes active tenant sessions. Provide a reason for the audit log.</DialogDescription>
          </DialogHeader>
          <label className="grid gap-2 text-sm font-medium" htmlFor="tenant-suspend-reason">Reason</label>
          <textarea id="tenant-suspend-reason" className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" value={suspendReason} onChange={(event) => setSuspendReason(event.target.value)} minLength={3} maxLength={500} required />
          <p className="text-xs text-muted-foreground">3 to 500 characters</p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSuspendDialogOpen(false)} disabled={suspendMutation.isPending}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={() => selectedId && suspendMutation.mutate({ id: selectedId, reason: suspendReason.trim() })} disabled={suspendMutation.isPending || suspendReason.trim().length < 3}>
              {suspendMutation.isPending ? "Suspending..." : "Suspend workspace"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={reactivateDialogOpen} onOpenChange={(open) => { if (!reactivateMutation.isPending) setReactivateDialogOpen(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reactivate workspace?</DialogTitle>
            <DialogDescription>This will return the workspace to READY status and clear its suspension reason.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReactivateDialogOpen(false)} disabled={reactivateMutation.isPending}>Cancel</Button>
            <Button type="button" onClick={() => selectedId && reactivateMutation.mutate(selectedId)} disabled={reactivateMutation.isPending}>
              {reactivateMutation.isPending ? "Reactivating..." : "Reactivate workspace"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
  const normalizedSlug = slug.trim().toLowerCase();
  const validSlug = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(normalizedSlug);
  const [slugToCheck, setSlugToCheck] = useState("");
  useEffect(() => {
    if (!validSlug) { setSlugToCheck(""); return; }
    const timer = window.setTimeout(() => setSlugToCheck(normalizedSlug), 350);
    return () => window.clearTimeout(timer);
  }, [normalizedSlug, validSlug]);
  const slugAvailability = useQuery({
    queryKey: ["platform", "tenant-slug-availability", slugToCheck],
    queryFn: () => checkPlatformTenantSlug(slugToCheck),
    enabled: Boolean(slugToCheck),
  });
  const slugAvailable = validSlug && slugToCheck === normalizedSlug && !slugAvailability.isFetching && !slugAvailability.isError && slugAvailability.data?.available === true;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ownerEmail.trim() && !ownerPhone.trim()) {
      setFormError("ওনারের ইমেইল অথবা ফোন দিন।");
      return;
    }
    if (!slugAvailable) {
      setFormError("Wait for a confirmed available slug before creating the workspace.");
      return;
    }
    setFormError("");
    onSubmit({ name, slug: normalizedSlug, planCode, owner: {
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
          <FormField id="new-tenant-slug" label="Subdomain slug" required>
            <Input id="new-tenant-slug" placeholder="rahman" value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} minLength={3} maxLength={30} pattern="[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]" required aria-describedby="tenant-slug-help" />
            <p id="tenant-slug-help" className="text-xs text-muted-foreground">{normalizedSlug || "workspace"}.bashadesk.com</p>
            {validSlug ? (
              slugToCheck !== normalizedSlug || slugAvailability.isFetching ? <p className="text-xs text-muted-foreground" role="status">Checking availability...</p>
                : slugAvailability.data?.available ? <p className="text-xs text-emerald-700" role="status">This subdomain is available.</p>
                  : slugAvailability.isError ? <p className="text-xs text-destructive" role="alert">Could not check availability. Try again.</p>
                    : <p className="text-xs text-destructive" role="status">This subdomain is {slugAvailability.data?.reason ?? "unavailable"}.</p>
            ) : null}
          </FormField>
          <FormField id="new-tenant-plan" label="প্ল্যান" required><NativeSelect id="new-tenant-plan" value={planCode} onChange={(event) => setPlanCode(event.target.value)} required disabled={plansLoading}><option value="">{plansLoading ? "প্ল্যান আসছে…" : "প্ল্যান বেছে নিন"}</option>{plans.map((plan) => <option key={plan.id} value={plan.code}>{plan.nameBn} ({plan.code})</option>)}</NativeSelect></FormField>
          <FormField id="new-owner-name" label="ওনারের নাম" required><Input id="new-owner-name" placeholder="ওনারের পূর্ণ নাম" value={ownerName} onChange={(event) => setOwnerName(event.target.value)} minLength={2} maxLength={120} required /></FormField>
          <FormField id="new-owner-email" label="ওনারের ইমেইল"><Input id="new-owner-email" type="email" placeholder="owner@example.com" value={ownerEmail} onChange={(event) => setOwnerEmail(event.target.value)} /></FormField>
          <FormField id="new-owner-phone" label="ওনারের ফোন"><Input id="new-owner-phone" type="tel" placeholder="+8801XXXXXXXXX" value={ownerPhone} onChange={(event) => setOwnerPhone(event.target.value)} /></FormField>
          <FormField id="new-owner-password" label="ওনারের পাসওয়ার্ড (ঐচ্ছিক)"><Input id="new-owner-password" type="password" placeholder="ফাঁকা রাখলে সেটআপ লিংক হবে" value={ownerPassword} onChange={(event) => setOwnerPassword(event.target.value)} minLength={12} maxLength={72} /></FormField>
          {formError ? <p role="alert" className="text-sm text-destructive md:col-span-2">{formError}</p> : null}
          <div className="flex justify-end gap-2 md:col-span-2"><Button type="button" variant="outline" onClick={onCancel}>বাতিল</Button><Button type="submit" disabled={submitting || plansLoading || plans.length === 0 || !slugAvailable}>{submitting ? "তৈরি হচ্ছে…" : "ওয়ার্কস্পেস তৈরি করুন"}</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}
