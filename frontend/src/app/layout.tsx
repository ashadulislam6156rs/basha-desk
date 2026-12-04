import type { Metadata } from "next";
import { AppProviders } from "@/providers/app-providers";
import { fetchPublicWebsiteSettingsServer } from "@/features/marketing/api/website-content.api";
import "sweetalert2/dist/sweetalert2.min.css";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await fetchPublicWebsiteSettingsServer();
  return {
    title: settings.metaTitle || settings.siteName,
    description: settings.metaDescription || settings.tagline || "Basha Desk property and rental management software.",
    icons: { icon: settings.faviconUrl || "/assets/logos/basha-desk-favicon.png" },
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
