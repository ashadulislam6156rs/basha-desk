"use client";

import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/common/form-field";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePlatformAuth } from "../hooks/use-platform-auth";

export function PlatformLoginForm() {
  const router = useRouter();
  const { login, isLoggingIn } = usePlatformAuth({ loadProfile: false });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function submitLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await login({ email: email.trim().toLowerCase(), password });
      router.replace("/platform");
      router.refresh();
    } catch (error) {
      toast.error("প্ল্যাটফর্মে লগইন ব্যর্থ হয়েছে", { description: error instanceof ApiError ? error.message : "আবার চেষ্টা করুন।" });
    }
  }

  return (
    <form className="space-y-5" onSubmit={submitLogin}>
      <FormField id="platform-email" label="প্ল্যাটফর্মের ইমেইল" required>
        <div className="relative">
          <Mail aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="platform-email" type="email" autoComplete="username" placeholder="name@example.com" className="h-11 pl-10" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>
      </FormField>
      <FormField id="platform-password" label="পাসওয়ার্ড" required>
        <div className="relative">
          <LockKeyhole aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="platform-password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="আপনার পাসওয়ার্ড" className="h-11 pl-10 pr-11" value={password} onChange={(event) => setPassword(event.target.value)} required />
          <button type="button" aria-label="পাসওয়ার্ড দেখুন" onClick={() => setShowPassword((current) => !current)} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground">
            {showPassword ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
          </button>
        </div>
      </FormField>
      <Button type="submit" className="w-full" size="lg" disabled={isLoggingIn}>
        {isLoggingIn ? "লগইন হচ্ছে..." : "প্ল্যাটফর্মে লগইন করুন"}<ShieldCheck aria-hidden="true" />
      </Button>
    </form>
  );
}
