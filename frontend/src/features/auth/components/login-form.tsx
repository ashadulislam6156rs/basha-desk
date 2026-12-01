"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LockKeyhole, LogIn, Mail, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "../hooks/use-auth";
import { loginFormSchema, type LoginFormValues } from "../schemas/login.schema";

const developmentSlug = process.env.NEXT_PUBLIC_DEVELOPMENT_TENANT_SLUG;

export function LoginForm() {
  const router = useRouter();
  const { login, isLoggingIn } = useAuth({ loadProfile: false });
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { identifier: "", password: "", tenantSlug: developmentSlug ?? "" },
  });

  async function onSubmit(values: LoginFormValues) {
    try {
      await login({
        identifier: values.identifier,
        password: values.password,
        tenantSlug: values.tenantSlug || undefined,
      });
      // session শেষে যে পেজ থেকে এসেছিল সেখানে ফেরা; শুধু নিজের সাইটের path (open redirect নয়)
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
      router.refresh();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "লগইন করা যায়নি। আবার চেষ্টা করুন।";
      toast.error("লগইন ব্যর্থ হয়েছে", { description: message });
    }
  }

  return (
    <form className="space-y-5" noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <div className="space-y-2">
        <Label htmlFor="identifier">ইমেইল বা মোবাইল নম্বর</Label>
        <div className="relative">
          <Mail aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="identifier"
            autoComplete="username"
            placeholder="name@example.com"
            className="h-11 pl-10"
            aria-invalid={Boolean(form.formState.errors.identifier)}
            {...form.register("identifier")}
          />
        </div>
        {form.formState.errors.identifier && <p className="text-sm text-destructive">{form.formState.errors.identifier.message}</p>}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="password">পাসওয়ার্ড</Label>
          <span className="text-xs text-muted-foreground">সহায়তা প্রয়োজন? Workspace Owner-এর সাথে যোগাযোগ করুন।</span>
        </div>
        <div className="relative">
          <LockKeyhole aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="আপনার পাসওয়ার্ড"
            className="h-11 pl-10 pr-11"
            aria-invalid={Boolean(form.formState.errors.password)}
            {...form.register("password")}
          />
          <button
            type="button"
            aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
            onClick={() => setShowPassword((current) => !current)}
            className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            {showPassword ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
          </button>
        </div>
        {form.formState.errors.password && <p className="text-sm text-destructive">{form.formState.errors.password.message}</p>}
      </div>

      <details className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
        <summary className="cursor-pointer font-medium text-muted-foreground">লোকাল development workspace</summary>
        <div className="mt-3 space-y-2">
          <Label htmlFor="tenantSlug">Workspace slug</Label>
          <Input id="tenantSlug" placeholder="your-workspace" className="h-10" {...form.register("tenantSlug")} />
          <p className="text-xs text-muted-foreground">লোকালহোস্টে tenant নির্বাচন করার জন্য ব্যবহার করুন। Production subdomain-এ এটি প্রয়োজন নেই।</p>
          {form.formState.errors.tenantSlug && <p className="text-sm text-destructive">{form.formState.errors.tenantSlug.message}</p>}
        </div>
      </details>

      <Button type="submit" size="lg" className="h-11 w-full" disabled={isLoggingIn}>
        {isLoggingIn ? "লগইন হচ্ছে..." : "লগইন করুন"}
        <LogIn aria-hidden="true" />
      </Button>

      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
        <span>আপনার তথ্য নিরাপদ ও এনক্রিপ্টেড থাকে</span>
      </div>
    </form>
  );
}
