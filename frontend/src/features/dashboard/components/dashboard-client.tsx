"use client";

import { Building2, ChevronRight, CircleDollarSign, FileText, LayoutDashboard, LogOut, Menu, ReceiptText, Settings, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BrandLogo } from "@/components/server/brand-logo";
import { ThemeToggle } from "@/components/client/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { ApiError } from "@/lib/api/api-error";

const navigation = [
  { label: "ড্যাশবোর্ড", icon: LayoutDashboard, href: "/dashboard", current: true },
  { label: "সম্পত্তি", icon: Building2, href: "/properties" },
  { label: "ভাড়াটিয়া", icon: UsersRound, href: "/renters" },
  { label: "চুক্তি", icon: FileText, href: "/agreements" },
  { label: "ইনভয়েস", icon: ReceiptText, href: "/invoices" },
  { label: "সেটিংস", icon: Settings, href: "/settings" },
];

const overviewCards = [
  { label: "মোট সম্পত্তি", value: "—", hint: "সম্পত্তি module প্রস্তুত হলে দেখা যাবে", icon: Building2 },
  { label: "চলমান চুক্তি", value: "—", hint: "চুক্তি module প্রস্তুত হলে দেখা যাবে", icon: FileText },
  { label: "এই মাসের আদায়", value: "—", hint: "Billing module প্রস্তুত হলে দেখা যাবে", icon: CircleDollarSign },
];

export function DashboardClient() {
  const router = useRouter();
  const { profile, user, tenant, membership, isLoading, error, logout, isLoggingOut } = useAuth();

  if (isLoading) return <DashboardSkeleton />;

  if (!profile) {
    const message = error instanceof ApiError && error.status === 401 ? "আপনার session শেষ হয়েছে। আবার লগইন করুন।" : "Workspace profile পাওয়া যায়নি।";
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6">
        <Card className="w-full max-w-md">
          <CardHeader><CardTitle>Workspace-এ প্রবেশ করা যাচ্ছে না</CardTitle><CardDescription>{message}</CardDescription></CardHeader>
          <CardContent><Button className="w-full" onClick={() => router.replace("/login")}>লগইন পেজে যান</Button></CardContent>
        </Card>
      </main>
    );
  }

  async function handleLogout() {
    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("লগআউট করা যায়নি", { description: "আবার চেষ্টা করুন।" });
    }
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-sidebar-border bg-sidebar lg:flex lg:flex-col">
        <div className="flex h-20 items-center px-6"><BrandLogo className="w-40" /></div>
        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="মূল নেভিগেশন">
          {navigation.map(({ label, icon: Icon, href, current }) => (
            <Link key={label} href={href} className={current ? "flex h-11 items-center gap-3 rounded-lg bg-sidebar-accent px-3 font-semibold text-sidebar-accent-foreground" : "flex h-11 items-center gap-3 rounded-lg px-3 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"}>
              <Icon aria-hidden="true" className="size-5" />{label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <p className="truncate px-3 text-sm font-semibold">{user?.name}</p>
          <p className="truncate px-3 text-xs text-muted-foreground">{membership?.role.nameEn}</p>
          <Button variant="ghost" className="mt-2 w-full justify-start" onClick={handleLogout} disabled={isLoggingOut}><LogOut aria-hidden="true" /> লগআউট</Button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3"><Button variant="ghost" size="icon" className="lg:hidden" aria-label="মেনু খুলুন"><Menu aria-hidden="true" /></Button><div><p className="text-sm font-semibold">{tenant?.name}</p><p className="text-xs text-muted-foreground">{tenant?.slug}.bashadesk.com</p></div></div>
          <div className="flex items-center gap-2"><ThemeToggle /><Badge variant="secondary">{membership?.role.nameBn}</Badge></div>
        </header>

        <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div><p className="text-sm font-medium text-primary">WORKSPACE OVERVIEW</p><h1 className="mt-1 font-brand text-3xl text-foreground">সুপ্রভাত, {user?.name}</h1><p className="mt-2 text-muted-foreground">আজ আপনার workspace-এর সারসংক্ষেপ দেখুন।</p></div>
            <Badge variant="outline">Property module শিগগিরই</Badge>
          </div>

          <section className="mt-7 grid gap-4 md:grid-cols-3" aria-label="Workspace summary">
            {overviewCards.map(({ label, value, hint, icon: Icon }) => <Card key={label}><CardHeader className="flex-row items-center justify-between space-y-0"><CardDescription>{label}</CardDescription><Icon aria-hidden="true" className="size-5 text-primary" /></CardHeader><CardContent><p className="font-latin text-3xl font-semibold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{hint}</p></CardContent></Card>)}
          </section>

          <section className="mt-7 grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
            <Card><CardHeader><CardTitle>শুরু করার তালিকা</CardTitle><CardDescription>আপনার workspace প্রস্তুত করতে নিচের ধাপগুলো শেষ করুন।</CardDescription></CardHeader><CardContent className="space-y-2"><DashboardTask title="প্রথম সম্পত্তি যোগ করুন" description="বাড়ি, অ্যাপার্টমেন্ট বা কমার্শিয়াল property তৈরি করুন।" /><DashboardTask title="টিম সদস্য invite করুন" description="Role এবং property scope দিয়ে নিরাপদ access দিন।" /><DashboardTask title="ভাড়াটিয়া ও চুক্তি যোগ করুন" description="পরবর্তী module-এ এই workflow চালু হবে।" /></CardContent></Card>
            <Card><CardHeader><CardTitle>সাম্প্রতিক কার্যক্রম</CardTitle><CardDescription>Workspace event এখানে দেখা যাবে।</CardDescription></CardHeader><CardContent className="flex min-h-52 flex-col items-center justify-center text-center"><ReceiptText aria-hidden="true" className="size-10 text-muted-foreground" /><p className="mt-3 font-medium">এখনও কোনো কার্যক্রম নেই</p><p className="mt-1 max-w-xs text-sm text-muted-foreground">আপনার টিম কাজ শুরু করলে সাম্প্রতিক update এখানে আসবে।</p></CardContent></Card>
          </section>
        </main>
      </div>
    </div>
  );
}

function DashboardTask({ title, description }: { title: string; description: string }) {
  return <button type="button" className="flex w-full items-center justify-between rounded-xl border border-border p-4 text-left transition-colors hover:bg-muted"><span><span className="block font-medium">{title}</span><span className="mt-1 block text-sm text-muted-foreground">{description}</span></span><ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" /></button>;
}

function DashboardSkeleton() {
  return <main className="min-h-screen bg-background p-6"><div className="mx-auto max-w-7xl space-y-6"><Skeleton className="h-14 w-full" /><Skeleton className="h-24 w-80" /><div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-36" /><Skeleton className="h-36" /><Skeleton className="h-36" /></div><Skeleton className="h-72" /></div></main>;
}
