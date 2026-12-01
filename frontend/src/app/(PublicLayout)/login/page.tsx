import { CurrentYear } from "@/components/server/current-year";
import { BrandLogo } from "@/components/server/brand-logo";
import { LoginForm } from "@/features/auth/components/login-form";

export const metadata = {
  title: "লগইন | Basha Desk",
  description: "Basha Desk workspace login.",
};

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_0.9fr]">
      <section className="hidden bg-primary p-10 lg:flex lg:flex-col lg:justify-between">
        <BrandLogo priority className="w-52 brightness-0 invert" />
        <div className="max-w-xl text-primary-foreground">
          <p className="font-brand text-5xl leading-tight">আপনার সম্পত্তি ব্যবস্থাপনা, এখন আরও সহজ।</p>
          <p className="mt-6 max-w-md text-lg text-primary-foreground/80">
            সম্পত্তি, ভাড়াটিয়া, চুক্তি ও আদায়ের সবকিছু এক জায়গা থেকে পরিচালনা করুন।
          </p>
        </div>
        <p className="text-sm text-primary-foreground/70">© <CurrentYear /> Basha Desk</p>
      </section>

      <main className="flex items-center justify-center bg-background px-4 py-10 sm:px-6">
        <section className="w-full max-w-md">
          <BrandLogo priority className="mb-10 w-48 lg:hidden" />
          <p className="text-sm font-semibold tracking-wide text-primary">BASHA DESK WORKSPACE</p>
          <h1 className="mt-2 font-brand text-3xl text-foreground">স্বাগতম ফিরে আসার জন্য</h1>
          <p className="mt-2 text-muted-foreground">আপনার workspace-এ প্রবেশ করতে তথ্য দিন।</p>
          <div className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
            <LoginForm />
          </div>
        </section>
      </main>
    </div>
  );
}
