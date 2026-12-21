"use client";

import { Building2, ChevronDown, CreditCard, Globe2, Home, LayoutDashboard, LifeBuoy, LogOut, Menu, Newspaper, PanelLeftClose, PanelLeftOpen, ScrollText, Settings2, UserRound, UsersRound, X } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BrandLogo } from "@/components/server/brand-logo";
import { GoogleTranslate } from "@/components/client/google-translate";
import { LanguageSelect } from "@/components/client/language-select";
import { ThemeToggle } from "@/components/client/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/common/profile/user-avatar";
import { getPlatformAvatarBlob } from "../api/platform-auth.api";
import { usePlatformAuth } from "../hooks/use-platform-auth";

const navigation = [
  { label: "ওভারভিউ", href: "/platform", icon: LayoutDashboard, available: true },
  { label: "টেন্যান্ট ও ওয়ার্কস্পেস", href: "/platform/tenants", icon: Building2, available: true },
  { label: "সাবস্ক্রিপশন ও বিলিং", href: "/platform/billing", icon: CreditCard, available: true },
  { label: "সাপোর্ট অ্যাক্সেস", href: "/platform/support", icon: LifeBuoy, available: true },
  { label: "ওয়েবসাইট সেটিংস", href: "/platform/website", icon: Globe2, available: true },
  { label: "ব্লগ", href: "/platform/blog", icon: Newspaper, available: true },
  { label: "অপারেশনস", href: "/platform/ops", icon: Settings2, available: true },
  { label: "প্ল্যাটফর্ম টিম", href: "/platform/team", icon: UsersRound, available: true },
  { label: "অডিট লগ", href: "/platform/audit", icon: ScrollText, available: true },
] as const;

const roleLabel: Record<string, string> = { SUPER_ADMIN: "সুপার অ্যাডমিন" };

export function PlatformAdminShell({ children }: Readonly<{ children: ReactNode }>) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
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

  const pageTitle = pathname === "/platform" ? "ওভারভিউ" : navigation.find((item) => item.href === pathname)?.label ?? "প্ল্যাটফর্ম";

  return (
    <div className="min-h-screen bg-muted/40 lg:flex">
      <GoogleTranslate />
      {mobileNavOpen ? <button type="button" aria-label="নেভিগেশন বন্ধ করুন" className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileNavOpen(false)} /> : null}
      <aside className={`${mobileNavOpen ? "fixed inset-y-0 left-0 z-50 flex" : "hidden"} ${sidebarCollapsed ? "w-[4.5rem]" : "w-[17rem]"} shrink-0 flex-col border-r border-border bg-background lg:sticky lg:top-0 lg:flex lg:h-screen`}>
        <div className={`flex h-[4.5rem] items-center border-b border-border ${sidebarCollapsed ? "justify-center px-2" : "justify-between px-5"}`}>
          <Link href="/platform" aria-label="প্ল্যাটফর্ম ওভারভিউ" onClick={() => setMobileNavOpen(false)} className="rounded-md bg-muted/40 px-2 py-1">
            <BrandLogo className={sidebarCollapsed ? "hidden" : "w-40"} />
            <Image src="/assets/logos/basha-desk-favicon.png" alt="Basha Desk" width={36} height={36} className={sidebarCollapsed ? "size-9 object-contain" : "hidden"} />
          </Link>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="নেভিগেশন বন্ধ করুন" onClick={() => setMobileNavOpen(false)}><X /></Button>
        </div>

        <div className={`px-4 pt-6 pb-2 text-[11px] font-semibold tracking-[0.12em] text-muted-foreground ${sidebarCollapsed ? "hidden" : ""}`}>প্ল্যাটফর্ম কন্ট্রোল</div>
        <nav aria-label="প্ল্যাটফর্ম নেভিগেশন" className={`flex-1 space-y-1 ${sidebarCollapsed ? "px-2" : "px-3"}`}>
          {navigation.map(({ label, href, icon: Icon, available }) => {
            const active = pathname === href || (href !== "/platform" && pathname.startsWith(`${href}/`));
            return available ? (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileNavOpen(false)}
                aria-current={active ? "page" : undefined}
                data-tooltip={sidebarCollapsed ? label : undefined}
                className={`group/sidebar-item relative flex min-h-10 items-center rounded-lg text-sm font-medium transition-colors ${sidebarCollapsed ? "justify-center px-0 before:pointer-events-none before:absolute before:left-[calc(100%+0.5rem)] before:top-1/2 before:z-50 before:-translate-y-1/2 before:rounded-md before:bg-slate-900 before:px-2.5 before:py-1.5 before:text-xs before:font-medium before:whitespace-nowrap before:text-white before:shadow-lg before:content-[attr(data-tooltip)] before:opacity-0 before:transition-opacity hover:before:opacity-100 focus-visible:before:opacity-100 after:pointer-events-none after:absolute after:left-[calc(100%+0.125rem)] after:top-1/2 after:z-50 after:-translate-y-1/2 after:border-y-[5px] after:border-y-transparent after:border-r-[6px] after:border-r-slate-900 after:content-[''] after:opacity-0 hover:after:opacity-100 focus-visible:after:opacity-100" : "gap-3 px-3"} ${active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-muted"}`}
              >
                <Icon aria-hidden="true" className="size-[18px]" />
                <span className={sidebarCollapsed ? "sr-only" : "flex-1"}>{label}</span>
              </Link>
            ) : (
              <div key={href} aria-disabled="true" title="এই মডিউল পরের ধাপে যুক্ত হবে" className="flex min-h-10 cursor-not-allowed items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground/70">
                <Icon aria-hidden="true" className="size-[18px]" />
                <span className={sidebarCollapsed ? "sr-only" : "flex-1"}>{label}</span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">শীঘ্রই</span>
              </div>
            );
          })}
        </nav>

        <div className={`space-y-3 border-t border-border ${sidebarCollapsed ? "p-2" : "p-4"}`}>
          <Link href="/" title={sidebarCollapsed ? "Public home" : undefined} className={`flex h-9 items-center rounded-lg text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${sidebarCollapsed ? "justify-center px-0" : "gap-2 px-3"}`}><Home aria-hidden="true" className="size-4 shrink-0" /><span className={sidebarCollapsed ? "sr-only" : ""}>পাবলিক হোম পেজ</span></Link>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[4.5rem] items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="outline" size="icon-lg" className="hidden lg:inline-flex" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}>{sidebarCollapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}</Button>
            <Button variant="outline" size="icon" className="lg:hidden" aria-label="নেভিগেশন খুলুন" onClick={() => setMobileNavOpen(true)}><Menu /></Button>
            <div className="min-w-0"><p className="truncate text-xs text-muted-foreground">প্ল্যাটফর্ম প্রশাসন</p><p className="truncate text-sm font-semibold">{pageTitle}</p></div>
          </div>
          <div className="flex items-center gap-3 sm:gap-4">
            <LanguageSelect />
            <ThemeToggle />
            {isLoading ? <span className="text-sm text-muted-foreground">প্ল্যাটফর্ম সেশন যাচাই হচ্ছে…</span> : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={<button type="button" aria-label="অ্যাকাউন্ট মেনু" className="group flex max-w-[15rem] cursor-pointer items-center gap-2.5 rounded-xl border border-primary/30 bg-primary/10 py-1.5 pl-1.5 pr-2.5 text-left outline-none transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring data-popup-open:border-primary/60 data-popup-open:bg-primary/15" />}>
                  <UserAvatar name={user.name} version={user.avatarVersion} scope="platform" load={getPlatformAvatarBlob} className="size-9 bg-primary text-sm text-primary-foreground" />
                  <span className="hidden min-w-0 flex-1 sm:block">
                    <span className="block truncate text-sm font-semibold leading-tight text-foreground">{user.name}</span>
                    <span className="block truncate text-xs leading-tight text-muted-foreground">{user.email}</span>
                  </span>
                  <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-primary transition-transform group-data-popup-open:rotate-180" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64 border border-primary/20 bg-popover">
                  <div className="flex items-center gap-3 rounded-md bg-primary/10 px-3 py-2.5">
                    <UserAvatar name={user.name} version={user.avatarVersion} scope="platform" load={getPlatformAvatarBlob} className="size-10 bg-primary text-base text-primary-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{user.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                      <Badge variant="secondary" className="mt-1">{roleLabel[user.role] ?? user.role.replaceAll("_", " ")}</Badge>
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem render={<Link href="/platform/profile" />} className="cursor-pointer py-2 focus:bg-primary/10 focus:text-foreground">
                    <UserRound aria-hidden="true" /> প্রোফাইল
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" className="cursor-pointer py-2" onClick={handleLogout}>
                    <LogOut aria-hidden="true" /> লগআউট
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] p-4 sm:p-6 lg:p-8">{isLoading ? <div className="grid min-h-64 place-items-center text-sm text-muted-foreground">প্ল্যাটফর্ম সেশন যাচাই হচ্ছে…</div> : user ? children : null}</main>
      </div>
    </div>
  );
}
