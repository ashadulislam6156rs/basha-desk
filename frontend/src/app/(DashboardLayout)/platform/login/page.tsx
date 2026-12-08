import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/server/brand-logo";
import { PlatformLoginForm } from "@/features/platform/components/platform-login-form";

export const metadata = { title: "Platform Login | Basha Desk" };

export default function PlatformLoginPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-muted/40 p-4">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <Link
          href="/"
          className="mb-6 inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          হোমপেজে ফিরুন
        </Link>
        <BrandLogo priority className="mb-8 w-48" />
        <p className="text-sm font-semibold tracking-wide text-primary">BASHA DESK প্ল্যাটফর্ম</p>
        <h1 className="mt-2 font-brand text-3xl">Platform প্রশাসন</h1>
        <p className="mt-2 text-sm text-muted-foreground">Super Admin এবং অনুমোদিত platform team-এর জন্য।</p>
        <div className="mt-7"><PlatformLoginForm /></div>
      </section>
    </main>
  );
}
