"use client";

import { ArrowRight, Menu } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { NAV } from "../content";
import { useMarketingSettings } from "./marketing-settings-provider";

function Logo({ className }: { className?: string }) {
  const settings = useMarketingSettings();
  return <Image src={settings.logoUrl || "/assets/logos/basha-desk-logo-transparent.png"} alt={settings.siteName} width={1530} height={476} priority unoptimized className={cn("h-auto w-36 sm:w-44", className)} />;
}

/** Sticky header: উপরে স্বচ্ছ, scroll করলে সাদা ঝাপসা + ছায়া; মোবাইলে পাশের মেনু। */
export function SiteHeader() {
  const settings = useMarketingSettings();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const active = (href: string) => !href.includes("#") && (pathname === href || pathname.startsWith(`${href}/`));

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300",
        scrolled ? "border-b border-border/70 bg-white/85 shadow-[0_8px_30px_-12px_rgb(17_79_77/0.25)] backdrop-blur-xl" : "bg-transparent",
      )}
    >
      <div className={cn("mx-auto flex max-w-7xl items-center justify-between px-4 transition-all sm:px-6 lg:px-8", scrolled ? "h-16" : "h-20")}>
        <Link href="/" aria-label={`${settings.siteName} হোম`} className="rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <Logo />
        </Link>

        <nav aria-label="প্রধান" className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active(item.href) ? "page" : undefined}
              className={cn(
                "relative rounded-full px-4 py-2 text-[15px] font-medium transition-colors hover:text-primary",
                active(item.href) ? "text-primary" : "text-foreground/80",
                "after:absolute after:inset-x-4 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-accent after:transition-transform hover:after:scale-x-100",
                active(item.href) && "after:scale-x-100",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/login" className="hidden rounded-full px-4 py-2 text-[15px] font-semibold text-primary hover:bg-primary/5 sm:inline-flex">
            লগইন
          </Link>
          <Link
            href="/contact?topic=trial"
            className="group hidden items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-[15px] font-semibold text-white shadow-lg shadow-primary/25 transition hover:-translate-y-0.5 hover:bg-[#0b3b39] hover:shadow-xl sm:inline-flex"
          >
            ফ্রি শুরু করুন
            <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Button variant="ghost" size="icon-lg" className="lg:hidden" aria-label="মেনু খুলুন" onClick={() => setOpen(true)}>
            <Menu aria-hidden="true" className="size-6" />
          </Button>
        </div>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="theme-light w-80 p-0">
          <SheetHeader className="border-b border-border">
            <SheetTitle>
              <Logo className="w-32" />
            </SheetTitle>
          </SheetHeader>
          <nav aria-label="মোবাইল মেনু" className="flex flex-col gap-1 p-4">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn("rounded-xl px-4 py-3 text-base font-medium hover:bg-muted", active(item.href) && "bg-secondary text-primary")}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto grid gap-2 border-t border-border p-4">
            <Link href="/login" onClick={() => setOpen(false)} className="rounded-xl border border-border px-4 py-3 text-center font-semibold text-primary">
              লগইন
            </Link>
            <Link href="/contact?topic=trial" onClick={() => setOpen(false)} className="rounded-xl bg-primary px-4 py-3 text-center font-semibold text-white">
              ফ্রি শুরু করুন
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
