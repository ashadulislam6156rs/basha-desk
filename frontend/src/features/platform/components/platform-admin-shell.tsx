"use client";

import { Building2, CreditCard, Globe2, Home, LayoutDashboard, LifeBuoy, LogOut, Menu, Newspaper, ScrollText, Settings2, UsersRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BrandLogo } from "@/components/server/brand-logo";
import { Button } from "@/components/ui/button";
import { usePlatformAuth } from "../hooks/use-platform-auth";

const navigation = [
  { label: "Overview", href: "/platform", icon: LayoutDashboard, available: true },
  { label: "Tenants & workspaces", href: "/platform/tenants", icon: Building2, available: true },
  { label: "Subscriptions & billing", href: "/platform/billing", icon: CreditCard, available: true },
  { label: "Support access", href: "/platform/support", icon: LifeBuoy, available: true },
  { label: "Website settings", href: "/platform/website", icon: Globe2, available: true },
  { label: "Blog", href: "/platform/blog", icon: Newspaper, available: true },
  { label: "Operations", href: "/platform/ops", icon: Settings2, available: true },
  { label: "Platform team", href: "/platform/team", icon: UsersRound, available: true },
  { label: "Audit log", href: "/platform/audit", icon: ScrollText, available: true },
] as const;

export function PlatformAdminShell({ children }: Readonly<{ children: ReactNode }>) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { user, isLoading, logout } = usePlatformAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isLoading && !user) router.replace("/platform/login");
  }, [isLoading, router, user]);

  useEffect(() => {
    const expire = () => {
      queryClient.removeQueries({ queryKey: ["platform"] });
      router.replace("/platform/login");
    };
    window.addEventListener("basha:session-expired", expire);
    return () => window.removeEventListener("basha:session-expired", expire);
  }, [queryClient, router]);

  async function handleLogout() {
    try {
      await logout();
      router.replace("/");
      router.refresh();
    } catch {
      toast.error("লগআউট করা যায়নি", { description: "আবার চেষ্টা করুন।" });
    }
  }

  const pageTitle = pathname === "/platform" ? "Overview" : navigation.find((item) => item.href === pathname)?.label ?? "Platform";

  return (
    <div className="min-h-screen bg-muted/40 lg:flex">
      {mobileNavOpen ? <button type="button" aria-label="Navigation বন্ধ করুন" className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileNavOpen(false)} /> : null}
      <aside className={`${mobileNavOpen ? "fixed inset-y-0 left-0 z-50 flex" : "hidden"} w-[17rem] shrink-0 flex-col border-r border-border bg-background lg:sticky lg:top-0 lg:flex lg:h-screen`}>
        <div className="flex h-[4.5rem] items-center justify-between border-b border-border px-5">
          <Link href="/platform" aria-label="Platform overview" onClick={() => setMobileNavOpen(false)} className="rounded-md bg-muted/40 px-2 py-1">
            <BrandLogo className="w-40" />
          </Link>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Navigation বন্ধ করুন" onClick={() => setMobileNavOpen(false)}><X /></Button>
        </div>

        <div className="px-4 pt-6 pb-2 text-[11px] font-semibold tracking-[0.12em] text-muted-foreground">PLATFORM CONTROL</div>
        <nav aria-label="Platform navigation" className="flex-1 space-y-1 px-3">
          {navigation.map(({ label, href, icon: Icon, available }) => {
            const active = pathname === href || (href !== "/platform" && pathname.startsWith(`${href}/`));
            return available ? (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileNavOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-muted"}`}
              >
                <Icon aria-hidden="true" className="size-[18px]" />
                <span className="flex-1">{label}</span>
              </Link>
            ) : (
              <div key={href} aria-disabled="true" title="এই module পরের ধাপে যুক্ত হবে" className="flex min-h-10 cursor-not-allowed items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground/70">
                <Icon aria-hidden="true" className="size-[18px]" />
                <span className="flex-1">{label}</span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">শীঘ্রই</span>
              </div>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-border p-4">
          <Link href="/" className="flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><Home aria-hidden="true" className="size-4" />Public home page</Link>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[4.5rem] items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="outline" size="icon" className="lg:hidden" aria-label="Navigation খুলুন" onClick={() => setMobileNavOpen(true)}><Menu /></Button>
            <div className="min-w-0"><p className="truncate text-xs text-muted-foreground">Platform administration</p><p className="truncate text-sm font-semibold">{pageTitle}</p></div>
          </div>
          <div className="flex items-center gap-3 sm:gap-4">
            {isLoading ? <span className="text-sm text-muted-foreground">Platform session যাচাই হচ্ছে…</span> : user ? <><div className="hidden text-right sm:block"><p className="max-w-48 truncate text-sm font-semibold">{user.name}</p><p className="text-xs text-muted-foreground">{user.role.replaceAll("_", " ")}</p></div><div aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{user.name.trim().slice(0, 1).toUpperCase()}</div><Button variant="outline" size="sm" onClick={handleLogout}><LogOut aria-hidden="true" /> <span className="hidden sm:inline">লগআউট</span></Button></> : null}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] p-4 sm:p-6 lg:p-8">{isLoading ? <div className="grid min-h-64 place-items-center text-sm text-muted-foreground">Platform session যাচাই হচ্ছে…</div> : user ? children : null}</main>
      </div>
    </div>
  );
}
