"use client";

import { Eye, EyeOff, KeyRound, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePlatformAuth } from "../hooks/use-platform-auth";

type Phase = "login" | "setup" | "confirm";

export function PlatformLoginForm() {
  const router = useRouter();
  const { login, setupMfa, confirmMfa, isLoggingIn, isSettingUpMfa, isConfirmingMfa } = usePlatformAuth({ loadProfile: false });
  const [phase, setPhase] = useState<Phase>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const openDashboard = () => { router.replace("/platform"); router.refresh(); };

  async function submitLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await login({ email: email.trim().toLowerCase(), password, code });
      openDashboard();
    } catch (error) {
      if (error instanceof ApiError && error.code === "ERR_MFA_SETUP_REQUIRED") {
        setPhase("setup");
        return;
      }
      toast.error("Platform login ব্যর্থ হয়েছে", { description: error instanceof ApiError ? error.message : "আবার চেষ্টা করুন।" });
    }
  }

  async function startMfaSetup() {
    try {
      const result = await setupMfa({ email: email.trim().toLowerCase(), password });
      setSecret(result.secret);
      setPhase("confirm");
    } catch (error) {
      toast.error("MFA setup শুরু করা যায়নি", { description: error instanceof ApiError ? error.message : "আবার চেষ্টা করুন।" });
    }
  }

  async function completeMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await confirmMfa({ email: email.trim().toLowerCase(), password, code });
      openDashboard();
    } catch (error) {
      toast.error("MFA code সঠিক নয়", { description: error instanceof ApiError ? error.message : "Authenticator-এর নতুন 6-digit code দিন।" });
    }
  }

  if (phase === "setup") return <section className="space-y-5"><div><h2 className="font-brand text-2xl">MFA চালু করুন</h2><p className="mt-2 text-sm text-muted-foreground">Platform administration নিরাপদ রাখতে authenticator app প্রয়োজন।</p></div><Button className="w-full" size="lg" onClick={startMfaSetup} disabled={isSettingUpMfa}>{isSettingUpMfa ? "প্রস্তুত হচ্ছে..." : "Authenticator setup শুরু করুন"}</Button></section>;

  if (phase === "confirm") return <form className="space-y-5" onSubmit={completeMfa}><div><h2 className="font-brand text-2xl">Authenticator যাচাই করুন</h2><p className="mt-2 text-sm text-muted-foreground">নিচের secret আপনার authenticator app-এ যোগ করুন, তারপর 6-digit code দিন।</p></div><div className="rounded-lg border border-border bg-muted p-3"><p className="text-xs font-medium text-muted-foreground">SECRET</p><code className="mt-1 block break-all font-mono text-sm text-foreground">{secret}</code></div><div className="space-y-2"><Label htmlFor="platform-mfa-code">6-digit code</Label><Input id="platform-mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" className="h-11 font-latin tracking-[0.35em]" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} required /></div><Button type="submit" className="w-full" size="lg" disabled={isConfirmingMfa}>{isConfirmingMfa ? "যাচাই হচ্ছে..." : "MFA চালু করুন"}<ShieldCheck aria-hidden="true" /></Button></form>;

  return <form className="space-y-5" onSubmit={submitLogin}><div className="space-y-2"><Label htmlFor="platform-email">Platform email</Label><div className="relative"><Mail aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="platform-email" type="email" autoComplete="username" className="h-11 pl-10" value={email} onChange={(event) => setEmail(event.target.value)} required /></div></div><div className="space-y-2"><Label htmlFor="platform-password">Password</Label><div className="relative"><LockKeyhole aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="platform-password" type={showPassword ? "text" : "password"} autoComplete="current-password" className="h-11 pl-10 pr-11" value={password} onChange={(event) => setPassword(event.target.value)} required /><button type="button" aria-label="পাসওয়ার্ড দেখুন" onClick={() => setShowPassword((current) => !current)} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground">{showPassword ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}</button></div></div><div className="space-y-2"><Label htmlFor="platform-code">Authenticator code <span className="font-normal text-muted-foreground">(MFA চালু থাকলে দিন)</span></Label><div className="relative"><KeyRound aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="platform-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" className="h-11 pl-10 font-latin tracking-[0.35em]" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} /></div></div><Button type="submit" className="w-full" size="lg" disabled={isLoggingIn}>{isLoggingIn ? "লগইন হচ্ছে..." : "Platform-এ লগইন করুন"}<ShieldCheck aria-hidden="true" /></Button></form>;
}
