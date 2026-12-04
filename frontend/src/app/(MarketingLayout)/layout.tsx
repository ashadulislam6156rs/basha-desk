import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/features/marketing/components/site-footer";
import { SiteHeader } from "@/features/marketing/components/site-header";
import { MarketingSettingsProvider } from "@/features/marketing/components/marketing-settings-provider";
import { fetchPublicWebsiteSettingsServer } from "@/features/marketing/api/website-content.api";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await fetchPublicWebsiteSettingsServer();
  const title = settings.metaTitle || settings.siteName;
  const description = settings.metaDescription || settings.tagline || "ভাড়া, ভাড়াটিয়া, চুক্তি ও আদায়: সব এক জায়গায়।";
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://bashadesk.com"),
    title: { default: title, template: `%s | ${settings.siteName}` },
    description,
    openGraph: { title, description, images: [settings.logoUrl || "/assets/logos/basha-desk-logo.png"], locale: "bn_BD", type: "website" },
  };
}

/** Marketing site: সবসময় light (brand-locked রং), user এর dark থিম যাই হোক। */
export default async function MarketingLayout({ children }: Readonly<{ children: ReactNode }>) {
  const settings = await fetchPublicWebsiteSettingsServer();
  return (
    <MarketingSettingsProvider settings={settings}><div className="theme-light flex min-h-screen flex-col font-sans">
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
      <SiteFooter settings={settings} />
    </div></MarketingSettingsProvider>
  );
}
