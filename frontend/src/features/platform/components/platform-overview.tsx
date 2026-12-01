"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, CircleAlert, Clock3, Plus, UsersRound } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listPlatformTenants } from "../api/platform-tenants.api";

function MetricCard({ title, value, caption, icon: Icon }: { title: string; value: string; caption: string; icon: typeof Building2 }) {
  return (
    <Card className="gap-0">
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="min-w-0"><p className="text-sm text-muted-foreground">{title}</p><p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs text-muted-foreground">{caption}</p></div>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-5" /></span>
      </CardContent>
    </Card>
  );
}

export function PlatformOverview() {
  const all = useQuery({ queryKey: ["platform", "tenants", "overview", "all"], queryFn: () => listPlatformTenants({ page: 1 }) });
  const ready = useQuery({ queryKey: ["platform", "tenants", "overview", "ready"], queryFn: () => listPlatformTenants({ page: 1, status: "READY" }) });
  const suspended = useQuery({ queryKey: ["platform", "tenants", "overview", "suspended"], queryFn: () => listPlatformTenants({ page: 1, status: "SUSPENDED" }) });
  const provisioning = useQuery({ queryKey: ["platform", "tenants", "overview", "provisioning"], queryFn: () => listPlatformTenants({ page: 1, status: "PROVISIONING" }) });
  const metricsLoading = all.isLoading || ready.isLoading || suspended.isLoading || provisioning.isLoading;
  const hasMetricsError = all.isError || ready.isError || suspended.isError || provisioning.isError;

  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-5 rounded-2xl bg-primary p-6 text-primary-foreground sm:flex-row sm:items-center sm:p-8">
        <div><p className="text-xs font-semibold tracking-[0.15em] text-primary-foreground/70">PLATFORM CONTROL CENTER</p><h1 className="mt-2 font-brand text-3xl">Platform overview</h1><p className="mt-2 max-w-2xl text-sm text-primary-foreground/80">Workspace health, client onboarding এবং platform operations এক জায়গা থেকে দেখুন।</p></div>
        <Link href="/platform/tenants" className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-background/90"><Plus aria-hidden="true" className="size-4" /> Workspace তৈরি করুন</Link>
      </section>

      <section aria-label="Workspace summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="মোট workspace" value={metricsLoading ? "—" : String(all.data?.meta.total ?? "—")} caption="সব client account" icon={Building2} />
        <MetricCard title="সক্রিয় workspace" value={metricsLoading ? "—" : String(ready.data?.meta.total ?? "—")} caption="READY status" icon={UsersRound} />
        <MetricCard title="তৈরি হচ্ছে" value={metricsLoading ? "—" : String(provisioning.data?.meta.total ?? "—")} caption="Provisioning in progress" icon={Clock3} />
        <MetricCard title="স্থগিত" value={metricsLoading ? "—" : String(suspended.data?.meta.total ?? "—")} caption="SUSPENDED status" icon={CircleAlert} />
      </section>

      {hasMetricsError ? <p role="alert" className="text-sm text-destructive">Workspace summary আনা যায়নি। Tenant management-এ গিয়ে আবার চেষ্টা করুন।</p> : null}

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,0.8fr)]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b">
            <div><CardTitle>সাম্প্রতিক workspace</CardTitle><CardDescription className="mt-1">সর্বশেষ তৈরি client workspace</CardDescription></div>
            <Link href="/platform/tenants" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">সব দেখুন <ArrowRight aria-hidden="true" className="size-4" /></Link>
          </CardHeader>
          <CardContent className="p-0">
            {all.isLoading ? <p className="p-6 text-sm text-muted-foreground">তথ্য আসছে…</p> : null}
            {all.isError ? <p role="alert" className="p-6 text-sm text-destructive">Workspace তালিকা আনা যায়নি।</p> : null}
            {all.data?.data.length === 0 ? <p className="p-6 text-sm text-muted-foreground">এখনো কোনো workspace তৈরি হয়নি।</p> : null}
            {all.data?.data.slice(0, 6).map((tenant) => (
              <Link key={tenant.id} href="/platform/tenants" className="flex items-center justify-between gap-4 border-b px-5 py-4 last:border-b-0 hover:bg-muted/40">
                <div className="flex min-w-0 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-primary"><Building2 aria-hidden="true" className="size-4" /></span><span className="min-w-0"><span className="block truncate text-sm font-medium">{tenant.name}</span><span className="block truncate text-xs text-muted-foreground">{tenant.slug}.bashadesk.com</span></span></div>
                <span className="shrink-0 text-right"><span className="block text-xs font-medium">{tenant.subscription?.plan.code ?? "No plan"}</span><span className="mt-1 block text-xs text-muted-foreground">{tenant.status}</span></span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Quick actions</CardTitle><CardDescription>প্রচলিত platform কাজ দ্রুত করুন</CardDescription></CardHeader>
          <CardContent className="grid gap-2">
            <Link href="/platform/tenants" className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm font-medium hover:bg-muted/50"><span className="flex items-center gap-3"><span className="grid size-8 place-items-center rounded-md bg-primary/10 text-primary"><Plus className="size-4" /></span>নতুন workspace তৈরি</span><ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" /></Link>
            <Link href="/platform/tenants" className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm font-medium hover:bg-muted/50"><span className="flex items-center gap-3"><span className="grid size-8 place-items-center rounded-md bg-primary/10 text-primary"><UsersRound className="size-4" /></span>Owner setup link তৈরি</span><ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" /></Link>
            <div className="mt-2 rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">Owner setup link তৈরি করতে Tenant management-এ workspace খুলে Owner status দেখুন।</div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
