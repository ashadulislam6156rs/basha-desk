import type { Metadata } from "next";
import { AppProviders } from "@/providers/app-providers";
import "sweetalert2/dist/sweetalert2.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Basha Desk | Property & Rental Management",
  description: "Basha Desk property and rental management software.",
  icons: {
    icon: "/assets/logos/basha-desk-favicon.png",
  },
};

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
