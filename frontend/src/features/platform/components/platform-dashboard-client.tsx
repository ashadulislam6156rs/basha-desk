"use client";

import { Building2, LogOut, ShieldCheck, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BrandLogo } from "@/components/server/brand-logo";
import { usePlatformAuth } from "../hooks/use-platform-auth";

export function PlatformDashboardClient() {
  const router = useRouter();
  const { user, isLoading, logout } = usePlatformAuth();

  useEffect(() => {
    if (!isLoading && !user) router.replace("/platform/login");
  }, [isLoading, router, user]);

  if (isLoading) return <main className="grid min-h-screen place-items-center bg-background text-muted-foreground">Platform session যাচাই হচ্ছে...</main>;
  if (!user) return null;

  async function handleLogout() { await logout(); router.replace("/platform/login"); router.refresh(); }

  return <main className="min-h-screen bg-muted/40"><header className="flex h-16 items-center justify-between border-b border-border bg-background px-4 sm:px-8"><BrandLogo className="w-36" /><div className="flex items-center gap-4"><div className="hidden text-right sm:block"><p className="text-sm font-semibold">{user.name}</p><p className="text-xs text-muted-foreground">{user.role}</p></div><Button variant="outline" onClick={handleLogout}><LogOut aria-hidden="true" /> লগআউট</Button></div></header><section className="mx-auto max-w-7xl p-4 sm:p-8"><p className="font-medium text-primary">PLATFORM ADMIN</p><h1 className="mt-1 font-brand text-3xl">স্বাগতম, {user.name}</h1><p className="mt-2 text-muted-foreground">Tenant, subscription এবং platform team ব্যবস্থাপনা এখান থেকে হবে।</p><div className="mt-8 grid gap-4 md:grid-cols-3"><PlatformCard icon={Building2} title="Tenant Management" description="নতুন client workspace ও domain পরিচালনা করুন।" /><PlatformCard icon={UsersRound} title="Platform Team" description="Platform role ও invitation ব্যবস্থাপনা করুন।" /><PlatformCard icon={ShieldCheck} title="Secure Access" description="MFA-enabled administration session সক্রিয় আছে।" /></div></section></main>;
}

function PlatformCard({ icon: Icon, title, description }: { icon: typeof Building2; title: string; description: string }) {
  return <Card><CardHeader><Icon aria-hidden="true" className="size-6 text-primary" /><CardTitle className="mt-3">{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent><p className="text-sm text-muted-foreground">Module UI শিগগিরই যুক্ত হবে।</p></CardContent></Card>;
}
