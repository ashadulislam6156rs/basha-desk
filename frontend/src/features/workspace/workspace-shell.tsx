"use client";

import { UserAvatar } from "@/components/common/profile/user-avatar";
import { getAvatarBlob } from "@/features/auth/api/auth.api";
import { ChevronDown, LogOut, Menu, MoreHorizontal, PanelLeftClose, PanelLeftOpen, UserRound, CreditCard } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { GoogleTranslate } from "@/components/client/google-translate";
import { LanguageSelect } from "@/components/client/language-select";
import { ThemeToggle } from "@/components/client/theme-toggle";
import { BrandLogo } from "@/components/server/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/common/states";
import { ApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/utils";
import { pick, SOURCE_LANGUAGE } from "@/lib/ui-language";
import type { AppLocale } from "@/lib/format";
import { isActive, visibleNav, type NavItem } from "./nav";
import { useWorkspace } from "./use-workspace";
import { WorkspaceNotificationBell } from "./components/workspace-notification-bell";

/**
 * Workspace shell (AppFlow §1.4, UI Spec §6.8):
 *  ডেস্কটপ: বাঁ sidebar (role-ভিত্তিক) + topbar। মোবাইল: নিচে bottom-nav (৪ + "আরও")।
 *  Session না থাকলে /login এ পাঠায়।
 */
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { profile, user, tenant, membership, permissions, isLoading, error, refetchProfile, logout, isLoggingOut } = useWorkspace();
  const queryClient = useQueryClient();
  const [moreOpen, setMoreOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Shell সবসময় বাংলায় render হয়; English এ Google Translate অনুবাদ করে।
  const language: AppLocale = SOURCE_LANGUAGE;

  const unauthenticated = !isLoading && !profile && error instanceof ApiError && error.status === 401;
  useEffect(() => {
    if (unauthenticated) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [unauthenticated, router, pathname]);

  useEffect(() => {
    const expire = () => {
      queryClient.clear();
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    };
    window.addEventListener("basha:session-expired", expire);
    return () => window.removeEventListener("basha:session-expired", expire);
  }, [pathname, queryClient, router]);

  if (isLoading || unauthenticated) return <ShellSkeleton />;
  if (!profile) {
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6">
        <ErrorState error={error} onRetry={() => refetchProfile()} />
      </main>
    );
  }

  const nav = visibleNav(permissions);
  if (membership?.role.code === "OWNER") {
    nav.push({ label: "\u09aa\u09cd\u09af\u09be\u0995\u09c7\u099c \u0993 \u09ac\u09bf\u09b2\u09bf\u0982", labelEn: "Plan & billing", href: "/subscription", icon: CreditCard });
  }
  const bottom = nav.filter((n) => n.bottom).slice(0, 4);

  async function handleLogout() {
    try {
      await logout();
      router.replace("/login");
    } catch {
      toast.error(pick(language, "লগআউট করা যায়নি", "Could not log out"), { description: pick(language, "আবার চেষ্টা করুন।", "Please try again.") });
    }
  }

  const userBlock = (
    <div className="border-t border-sidebar-border p-3">
      <p className={cn("truncate px-3 text-sm font-semibold", sidebarCollapsed && "sr-only")}>{user?.name}</p>
      <p className={cn("truncate px-3 text-xs text-muted-foreground", sidebarCollapsed && "sr-only")}>{user?.email ?? user?.phone}</p>
      <Button variant="ghost" className={cn("mt-2 w-full", sidebarCollapsed ? "justify-center px-0" : "justify-start")} title={sidebarCollapsed ? "Log out" : undefined} onClick={handleLogout} disabled={isLoggingOut}>
        <LogOut aria-hidden="true" /> <span className={sidebarCollapsed ? "sr-only" : ""}>{pick(language, "লগআউট", "Log out")}</span>
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-muted/40">
      <GoogleTranslate />
      <aside className={cn("fixed inset-y-0 left-0 z-20 hidden border-r border-sidebar-border bg-sidebar lg:flex lg:flex-col", sidebarCollapsed ? "w-[4.5rem]" : "w-64")}>
        <div className={cn("flex h-16 items-center", sidebarCollapsed ? "justify-center px-2" : "px-6")}>
          <Link href="/dashboard" aria-label="ড্যাশবোর্ড">
            <BrandLogo className={cn("w-36", sidebarCollapsed && "hidden")} />
            <Image src="/assets/logos/basha-desk-favicon.png" alt="Basha Desk" width={36} height={36} className={cn("size-9 object-contain", !sidebarCollapsed && "hidden")} />
          </Link>
        </div>
        <NavList items={nav} pathname={pathname} language={language} collapsed={sidebarCollapsed} />
        {userBlock}
      </aside>

      <div className={cn(sidebarCollapsed ? "lg:pl-[4.5rem]" : "lg:pl-64")}>
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="outline" size="icon-lg" className="hidden lg:inline-flex" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}>{sidebarCollapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}</Button>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label={pick(language, "মেনু খুলুন", "Open menu")} onClick={() => setMoreOpen(true)}>
              <Menu aria-hidden="true" />
            </Button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{tenant?.name}</p>
              <p className="truncate text-xs text-muted-foreground">{tenant?.resolvedHost}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSelect />
            <WorkspaceNotificationBell />
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger render={<button type="button" aria-label={pick(language, "অ্যাকাউন্ট মেনু", "Account menu")} className="group flex max-w-[15rem] cursor-pointer items-center gap-2.5 rounded-xl border border-primary/30 bg-primary/10 py-1.5 pl-1.5 pr-2.5 text-left outline-none transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring data-popup-open:border-primary/60 data-popup-open:bg-primary/15" />}>
                <UserAvatar name={user?.name ?? "?"} version={user?.avatarVersion} scope="tenant" load={getAvatarBlob} className="size-9 bg-primary text-sm text-primary-foreground" />
                <span className="hidden min-w-0 flex-1 sm:block">
                  <span className="block truncate text-sm font-semibold leading-tight text-foreground">{user?.name}</span>
                  <span className="block truncate text-xs leading-tight text-muted-foreground">{user?.email ?? user?.phone}</span>
                </span>
                <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-primary transition-transform group-data-popup-open:rotate-180" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 border border-primary/20 bg-popover">
                <div className="flex items-center gap-3 rounded-md bg-primary/10 px-3 py-2.5">
                  <UserAvatar name={user?.name ?? "?"} version={user?.avatarVersion} scope="tenant" load={getAvatarBlob} className="size-10 bg-primary text-base text-primary-foreground" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{user?.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{user?.email ?? user?.phone}</p>
                    <Badge variant="secondary" className="mt-1">{language === "en" ? membership?.role.nameEn ?? membership?.role.nameBn : membership?.role.nameBn}</Badge>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<Link href="/profile" />} className="cursor-pointer py-2 focus:bg-primary/10 focus:text-foreground">
                  <UserRound aria-hidden="true" /> {pick(language, "প্রোফাইল", "Profile")}
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" className="cursor-pointer py-2" disabled={isLoggingOut} onClick={handleLogout}>
                  <LogOut aria-hidden="true" /> {pick(language, "লগআউট", "Log out")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 pb-24 sm:px-6 lg:pb-8">{children}</main>
      </div>

      {/* মোবাইল bottom-nav */}
      <nav aria-label="নিচের নেভিগেশন" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {bottom.map(({ label, labelEn, href, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(pathname, href) ? "page" : undefined}
            className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px]", isActive(pathname, href) ? "font-semibold text-primary" : "text-muted-foreground")}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            <span className="truncate">{pick(language, label, labelEn)}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setMoreOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground">
          <MoreHorizontal aria-hidden="true" className="size-5" />
          {pick(language, "আরও", "More")}
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="left" className="flex w-72 flex-col p-0">
          <SheetHeader className="border-b border-border">
            <SheetTitle>
              <BrandLogo className="w-32" />
            </SheetTitle>
          </SheetHeader>
          <NavList items={nav} pathname={pathname} language={language} onNavigate={() => setMoreOpen(false)} />
          {userBlock}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function NavList({ items, pathname, language, onNavigate, collapsed = false }: { items: NavItem[]; pathname: string; language: AppLocale; onNavigate?: () => void; collapsed?: boolean }) {
  return (
    <nav className={cn("flex-1 space-y-1 px-3 py-4", collapsed ? "overflow-visible" : "overflow-y-auto")} aria-label={pick(language, "মূল নেভিগেশন", "Main navigation")}>
      {items.map(({ label, labelEn, href, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            data-tooltip={collapsed ? pick(language, label, labelEn) : undefined}
            className={cn(
              "group/sidebar-item relative flex h-11 items-center rounded-lg",
              collapsed && "before:pointer-events-none before:absolute before:left-[calc(100%+0.5rem)] before:top-1/2 before:z-50 before:-translate-y-1/2 before:rounded-md before:bg-slate-900 before:px-2.5 before:py-1.5 before:text-xs before:font-medium before:whitespace-nowrap before:text-white before:shadow-lg before:content-[attr(data-tooltip)] before:opacity-0 before:transition-opacity hover:before:opacity-100 focus-visible:before:opacity-100 after:pointer-events-none after:absolute after:left-[calc(100%+0.125rem)] after:top-1/2 after:z-50 after:-translate-y-1/2 after:border-y-[5px] after:border-y-transparent after:border-r-[6px] after:border-r-slate-900 after:content-[''] after:opacity-0 hover:after:opacity-100 focus-visible:after:opacity-100",
              collapsed ? "justify-center px-0" : "gap-3 px-3",
              active ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            <span className={cn("truncate", collapsed && "sr-only")}>{pick(language, label, labelEn)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function ShellSkeleton() {
  return (
    <div className="min-h-screen bg-muted/40 lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 space-y-3 border-r border-border bg-sidebar p-4 lg:block">
        <Skeleton className="h-10 w-36" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </aside>
      <div className="h-16 border-b border-border bg-background" />
      <div className="mx-auto max-w-7xl space-y-4 p-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  );
}
