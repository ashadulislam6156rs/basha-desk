"use client";

import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/common/form-field";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePlatformAuth } from "../hooks/use-platform-auth";

type Phase = "login" | "setup" | "confirm";

function SixDigitCodeInput({
  idPrefix,
  label,
  digits,
  onChange,
  required = false,
}: {
  idPrefix: string;
  label: string;
  digits: string[];
  onChange: (digits: string[]) => void;
  required?: boolean;
}) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  function fillFrom(index: number, value: string) {
    const incoming = value.replace(/\D/g, "").slice(0, 6 - index);
    if (!incoming) return;
    const next = [...digits];
    for (let offset = 0; offset < incoming.length; offset += 1) {
      next[index + offset] = incoming[offset];
    }
    onChange(next);
    inputs.current[Math.min(index + incoming.length, 5)]?.focus();
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={`${idPrefix}-0`}>
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <div className="flex gap-2" dir="ltr">
        {digits.map((digit, index) => (
          <Input
            key={index}
            ref={(element) => { inputs.current[index] = element; }}
            id={`${idPrefix}-${index}`}
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            placeholder="·"
            aria-label={`${label}, digit ${index + 1}`}
            className="size-12 shrink-0 p-0 text-center font-mono text-lg"
            value={digit}
            onChange={(event) => {
              const value = event.target.value;
              if (!value) {
                onChange(digits.map((current, digitIndex) => digitIndex === index ? "" : current));
              } else {
                fillFrom(index, value);
              }
            }}
            onPaste={(event) => {
              event.preventDefault();
              fillFrom(index, event.clipboardData.getData("text"));
            }}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digit && index > 0) {
                inputs.current[index - 1]?.focus();
              } else if (event.key === "ArrowLeft" && index > 0) {
                inputs.current[index - 1]?.focus();
              } else if (event.key === "ArrowRight" && index < 5) {
                inputs.current[index + 1]?.focus();
              }
            }}
            required={required}
          />
        ))}
      </div>
    </div>
  );
}

export function PlatformLoginForm() {
  const router = useRouter();
  const { login, setupMfa, confirmMfa, isLoggingIn, isSettingUpMfa, isConfirmingMfa } = usePlatformAuth({ loadProfile: false });
  const [phase, setPhase] = useState<Phase>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginCodeDigits, setLoginCodeDigits] = useState(["", "", "", "", "", ""]);
  const [mfaCodeDigits, setMfaCodeDigits] = useState(["", "", "", "", "", ""]);
  const [secret, setSecret] = useState("");
  const [otpauthUrl, setOtpauthUrl] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const openDashboard = () => { router.replace("/platform"); router.refresh(); };

  async function submitLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await login({
        email: email.trim().toLowerCase(),
        password,
        ...(loginCodeDigits.every(Boolean) ? { code: loginCodeDigits.join("") } : {}),
      });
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
      setOtpauthUrl(result.otpauthUrl);
      setLoginCodeDigits(["", "", "", "", "", ""]);
      setMfaCodeDigits(["", "", "", "", "", ""]);
      setPhase("confirm");
    } catch (error) {
      toast.error("MFA setup শুরু করা যায়নি", { description: error instanceof ApiError ? error.message : "আবার চেষ্টা করুন।" });
    }
  }

  async function completeMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await confirmMfa({ email: email.trim().toLowerCase(), password, code: mfaCodeDigits.join("") });
      openDashboard();
    } catch (error) {
      toast.error("MFA code সঠিক নয়", { description: error instanceof ApiError ? error.message : "Authenticator-এর নতুন 6-digit code দিন।" });
    }
  }

  if (phase === "setup") return <section className="space-y-5"><div><h2 className="font-brand text-2xl">MFA চালু করুন</h2><p className="mt-2 text-sm text-muted-foreground">Platform administration নিরাপদ রাখতে authenticator app প্রয়োজন।</p></div><Button className="w-full" size="lg" onClick={startMfaSetup} disabled={isSettingUpMfa}>{isSettingUpMfa ? "প্রস্তুত হচ্ছে..." : "Authenticator setup শুরু করুন"}</Button></section>;

  if (phase === "confirm") return (
    <form className="space-y-5" onSubmit={completeMfa}>
      <div>
        <h2 className="font-brand text-2xl">Authenticator যাচাই করুন</h2>
        <p className="mt-2 text-sm text-muted-foreground">Authenticator app খুলে QR code স্ক্যান করুন। স্ক্যান সম্ভব না হলে secret দেখিয়ে হাতে যোগ করুন। তারপর app-এর 6-digit code দিন।</p>
      </div>
      <div className="flex justify-center rounded-lg border border-border bg-white p-4">
        <QRCodeSVG value={otpauthUrl} size={192} level="M" marginSize={2} aria-label="Authenticator setup QR code" />
      </div>
      <div className="rounded-lg border border-border bg-muted p-3">
        <button
          type="button"
          className="flex items-center gap-2 text-sm font-medium text-foreground"
          aria-expanded={showSecret}
          onClick={() => setShowSecret((current) => !current)}
        >
          {showSecret ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
          {showSecret ? "Secret লুকান" : "Secret দেখান"}
        </button>
        {showSecret && <code className="mt-2 block break-all font-mono text-sm text-foreground">{secret}</code>}
      </div>
      <SixDigitCodeInput idPrefix="platform-mfa-code" label="6-digit code" digits={mfaCodeDigits} onChange={setMfaCodeDigits} required />
      <Button type="submit" className="w-full" size="lg" disabled={isConfirmingMfa}>
        {isConfirmingMfa ? "যাচাই হচ্ছে..." : "MFA চালু করুন"}<ShieldCheck aria-hidden="true" />
      </Button>
    </form>
  );

  return (
    <form className="space-y-5" onSubmit={submitLogin}>
      <FormField id="platform-email" label="Platform email" required>
        <div className="relative">
          <Mail aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="platform-email" type="email" autoComplete="username" placeholder="name@example.com" className="h-11 pl-10" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>
      </FormField>
      <FormField id="platform-password" label="Password" required>
        <div className="relative">
          <LockKeyhole aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="platform-password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="আপনার পাসওয়ার্ড" className="h-11 pl-10 pr-11" value={password} onChange={(event) => setPassword(event.target.value)} required />
          <button type="button" aria-label="পাসওয়ার্ড দেখুন" onClick={() => setShowPassword((current) => !current)} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground">
            {showPassword ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
          </button>
        </div>
      </FormField>
      <SixDigitCodeInput
        idPrefix="platform-login-code"
        label="Authenticator code (MFA চালু থাকলে দিন)"
        digits={loginCodeDigits}
        onChange={setLoginCodeDigits}
      />
      <Button type="submit" className="w-full" size="lg" disabled={isLoggingIn}>
        {isLoggingIn ? "লগইন হচ্ছে..." : "Platform-এ লগইন করুন"}<ShieldCheck aria-hidden="true" />
      </Button>
    </form>
  );
}
