import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/features/marketing/components/site-footer";
import { SiteHeader } from "@/features/marketing/components/site-header";

export const metadata: Metadata = {
  // social share এর ছবির পূর্ণ URL এর জন্য
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://bashadesk.com"),
  title: {
    default: "Basha Desk | বাসা ও ভাড়ার সহজ হিসাব",
    template: "%s | Basha Desk",
  },
  description: "বাংলাদেশের বাড়িওয়ালা ও প্রপার্টি কোম্পানির জন্য ভাড়া, ভাড়াটিয়া, চুক্তি ও আদায়ের সফটওয়্যার। পুরোপুরি বাংলায়, ১২ মাস ফ্রি।",
  openGraph: {
    title: "Basha Desk | বাসা ও ভাড়ার সহজ হিসাব",
    description: "ভাড়া, ভাড়াটিয়া, চুক্তি ও আদায়: সব এক জায়গায়, পুরোপুরি বাংলায়।",
    images: ["/assets/logos/basha-desk-logo.png"],
    locale: "bn_BD",
    type: "website",
  },
};

/** Marketing site: সবসময় light (brand-locked রং), user এর dark থিম যাই হোক। */
export default function MarketingLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="theme-light flex min-h-screen flex-col font-sans">
      <a href="#main" className="sr-only z-[60] rounded-lg bg-primary px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        মূল লেখায় যান
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <noscript>
        {/* JS বন্ধ থাকলে reveal animation এর লুকানো কনটেন্ট দেখাও */}
        <style>{`[data-reveal]{opacity:1!important;transform:none!important;filter:none!important}`}</style>
      </noscript>
      <SiteFooter />
    </div>
  );
}
