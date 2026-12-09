"use client";

import { useRef, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { BadgeCheck, Camera, Check, KeyRound, Loader2, Save, ShieldCheck, Trash2, User, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api/api-error";
import { errorMessage } from "@/lib/api/error-messages";
import { cn } from "@/lib/utils";
import { PasswordField } from "./password-field";
import { UserAvatar } from "./user-avatar";

export type ProfileViewProps = {
  scope: "tenant" | "platform";
  name: string;
  email: string | null;
  phone?: string | null;
  roleLabel: string;
  /** hero র নিচের লাইন, যেমন workspace এর নাম */
  subtitle?: string;
  avatarVersion: string | null | undefined;
  overview: Array<{ icon: LucideIcon; label: string; value: string }>;
  api: {
    loadAvatar: () => Promise<Blob>;
    uploadAvatar: (file: Blob) => Promise<unknown>;
    removeAvatar: () => Promise<unknown>;
    saveName: (name: string) => Promise<unknown>;
    changePassword: (input: { currentPassword: string; newPassword: string }) => Promise<unknown>;
  };
};

const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
const AVATAR_PICK_LIMIT = 15 * 1024 * 1024; // বাছাইয়ের সীমা; আপলোডের আগে ছোট করা হয়
const AVATAR_UPLOAD_LIMIT = 3 * 1024 * 1024; // সার্ভারের সীমা

/** ফোনের বড় ছবি ছোট (≤১০২৪px, WebP) করে পাঠানো হয়, যাতে আপলোড দ্রুত হয়। সম্ভব না হলে মূল ফাইল (≤৩MB হলে)। */
async function prepareAvatar(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
    if (blob && blob.size <= AVATAR_UPLOAD_LIMIT) return blob;
  } catch { /* নিচে মূল ফাইল চেষ্টা */ }
  if (file.size > AVATAR_UPLOAD_LIMIT) throw new Error("ছবিটি ছোট করা যায়নি। ৩ MB এর কম একটি ছবি দিন।");
  return file;
}

function SectionCard({ icon: Icon, title, description, children }: { icon: LucideIcon; title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card shadow-sm">
      <header className="flex items-start gap-3 border-b border-border px-5 py-4 sm:px-6">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><Icon className="size-[18px]" /></span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-tight">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
      </header>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

function ReadOnlyField({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex h-10 items-center rounded-lg border border-border bg-muted/60 px-3 text-sm text-foreground/80">
        <span className="truncate">{value || "—"}</span>
      </div>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

const RULES: Array<{ label: string; test: (v: string) => boolean }> = [
  { label: "কমপক্ষে ১০ অক্ষর", test: (v) => v.length >= 10 },
  { label: "একটি অক্ষর (A–Z)", test: (v) => /[A-Za-z]/.test(v) },
  { label: "একটি সংখ্যা (0–9)", test: (v) => /\d/.test(v) },
];

function strengthOf(value: string) {
  if (!RULES.every((r) => r.test(value))) return { level: value ? 1 : 0, label: value ? "দুর্বল" : "", bar: "bg-status-danger-fg" };
  const extras = [value.length >= 14, /[a-z]/.test(value) && /[A-Z]/.test(value), /[^A-Za-z0-9]/.test(value)].filter(Boolean).length;
  return extras >= 2 ? { level: 3, label: "শক্তিশালী", bar: "bg-status-success-fg" } : { level: 2, label: "মোটামুটি", bar: "bg-status-warning-fg" };
}

export function ProfileView({ scope, name, email, phone, roleLabel, subtitle, avatarVersion, overview, api }: ProfileViewProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [draftName, setDraftName] = useState(name);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [currentError, setCurrentError] = useState<string>();

  const uploadAvatar = useMutation({
    mutationFn: async (file: File) => {
      if (!AVATAR_TYPES.includes(file.type)) throw new Error("শুধু JPEG, PNG বা WebP ছবি দেওয়া যাবে।");
      if (file.size > AVATAR_PICK_LIMIT) throw new Error("ছবিটি ১৫ MB এর বেশি।");
      return api.uploadAvatar(await prepareAvatar(file));
    },
    onSuccess: () => toast.success("প্রোফাইল ছবি আপডেট হয়েছে"),
    onError: (error) => toast.error("ছবি আপলোড হয়নি", { description: error instanceof ApiError ? errorMessage(error) : error.message }),
  });
  const removeAvatar = useMutation({
    mutationFn: api.removeAvatar,
    onSuccess: () => toast.success("প্রোফাইল ছবি সরানো হয়েছে"),
    onError: (error) => toast.error("ছবি সরানো যায়নি", { description: errorMessage(error) }),
  });
  const saveName = useMutation({
    mutationFn: api.saveName,
    onSuccess: () => toast.success("প্রোফাইল সংরক্ষিত হয়েছে"),
    onError: (error) => toast.error("সংরক্ষণ হয়নি", { description: errorMessage(error) }),
  });
  const changePassword = useMutation({
    mutationFn: api.changePassword,
    onSuccess: () => {
      setCurrent(""); setNext(""); setConfirm(""); setCurrentError(undefined);
      toast.success("পাসওয়ার্ড বদলানো হয়েছে", { description: "অন্য সব ডিভাইসের লগইন বন্ধ করা হয়েছে।" });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "ERR_CURRENT_PASSWORD") setCurrentError(errorMessage(error));
      else toast.error("পাসওয়ার্ড বদলানো যায়নি", { description: errorMessage(error) });
    },
  });

  const trimmed = draftName.trim();
  const nameChanged = trimmed !== name && trimmed.length >= 2;
  const strength = strengthOf(next);
  const mismatch = confirm.length > 0 && confirm !== next;
  const passwordReady = current.length > 0 && RULES.every((r) => r.test(next)) && next !== current && confirm === next;
  const avatarBusy = uploadAvatar.isPending || removeAvatar.isPending;

  const submitName = (event: FormEvent) => { event.preventDefault(); if (nameChanged) saveName.mutate(trimmed); };
  const submitPassword = (event: FormEvent) => { event.preventDefault(); if (passwordReady) changePassword.mutate({ currentPassword: current, newPassword: next }); };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* ---------- Hero ---------- */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div aria-hidden="true" className="relative h-32 bg-primary sm:h-40">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_30%,color-mix(in_oklch,var(--primary-foreground)_16%,transparent),transparent_42%),radial-gradient(circle_at_85%_10%,color-mix(in_oklch,var(--accent)_38%,transparent),transparent_40%)]" />
          <div className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(var(--primary-foreground)_1px,transparent_1px),linear-gradient(90deg,var(--primary-foreground)_1px,transparent_1px)] [background-size:28px_28px]" />
        </div>
        <div className="px-5 pb-6 sm:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
              <div className="relative -mt-14 w-fit sm:-mt-16">
                <UserAvatar name={name} version={avatarVersion} scope={scope} load={api.loadAvatar} size="lg" className="size-28 ring-4 ring-card sm:size-32 sm:text-5xl" />
                {avatarBusy ? (
                  <span className="absolute inset-0 grid place-items-center rounded-full bg-foreground/45 text-background"><Loader2 className="size-6 animate-spin" /></span>
                ) : null}
                <button type="button" onClick={() => fileInput.current?.click()} disabled={avatarBusy} aria-label="প্রোফাইল ছবি বদলান"
                  className="absolute bottom-1 right-1 grid size-9 place-items-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-md transition-colors hover:bg-primary-hover disabled:opacity-60">
                  <Camera className="size-4" />
                </button>
                <input ref={fileInput} type="file" accept={AVATAR_TYPES.join(",")} className="sr-only" tabIndex={-1}
                  onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) uploadAvatar.mutate(file); }} />
              </div>
              <div className="min-w-0 sm:pt-4">
                <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">{name}</h1>
                {email ? <p className="truncate text-sm text-muted-foreground">{email}</p> : null}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground"><ShieldCheck className="size-3.5" />{roleLabel}</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-status-success-bg px-2.5 py-1 text-xs font-semibold text-status-success-fg"><BadgeCheck className="size-3.5" />সক্রিয়</span>
                  {subtitle ? <span className="truncate text-xs text-muted-foreground">{subtitle}</span> : null}
                </div>
              </div>
            </div>
            <div className="flex gap-2 sm:pt-4">
              <Button variant="outline" size="lg" onClick={() => fileInput.current?.click()} disabled={avatarBusy}><Camera />ছবি বদলান</Button>
              {avatarVersion ? <Button variant="ghost" size="lg" onClick={() => removeAvatar.mutate()} disabled={avatarBusy} className="text-destructive hover:text-destructive"><Trash2 />সরান</Button> : null}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          {/* ---------- ব্যক্তিগত তথ্য ---------- */}
          <SectionCard icon={User} title="ব্যক্তিগত তথ্য" description="আপনার নাম এখানে বদলাতে পারবেন। বাকি তথ্য অ্যাডমিন পরিচালনা করেন।">
            <form onSubmit={submitName} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="profile-name">পূর্ণ নাম <span className="text-destructive">*</span></Label>
                  <Input id="profile-name" value={draftName} onChange={(e) => setDraftName(e.target.value)} maxLength={120} className="h-10" aria-invalid={draftName.trim().length > 0 && draftName.trim().length < 2} />
                </div>
                <ReadOnlyField label="ইমেইল" value={email ?? ""} />
                {phone !== undefined ? <ReadOnlyField label="ফোন" value={phone ?? ""} /> : <ReadOnlyField label="ভূমিকা" value={roleLabel} />}
              </div>
              <div className="flex items-center justify-end gap-3">
                {nameChanged ? <Button type="button" variant="ghost" size="lg" onClick={() => setDraftName(name)}>বাতিল</Button> : null}
                <Button type="submit" size="lg" disabled={!nameChanged || saveName.isPending}>
                  {saveName.isPending ? <Loader2 className="animate-spin" /> : <Save />}সংরক্ষণ করুন
                </Button>
              </div>
            </form>
          </SectionCard>

          {/* ---------- পাসওয়ার্ড ---------- */}
          <SectionCard icon={KeyRound} title="পাসওয়ার্ড বদলান" description="বদলালে অন্য সব ডিভাইসে আপনি লগআউট হয়ে যাবেন।">
            <form onSubmit={submitPassword} className="space-y-5">
              <PasswordField label="বর্তমান পাসওয়ার্ড" value={current} onChange={(v) => { setCurrent(v); setCurrentError(undefined); }} autoComplete="current-password" error={currentError} />
              <div className="grid gap-5 sm:grid-cols-2">
                <PasswordField label="নতুন পাসওয়ার্ড" value={next} onChange={setNext} autoComplete="new-password" />
                <PasswordField label="নতুন পাসওয়ার্ড আবার লিখুন" value={confirm} onChange={setConfirm} autoComplete="new-password" error={mismatch ? "পাসওয়ার্ড দুটি মিলছে না।" : undefined} />
              </div>
              <div className="rounded-xl bg-muted/60 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex flex-1 gap-1.5" aria-hidden="true">
                    {[1, 2, 3].map((i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full bg-border transition-colors", strength.level >= i && strength.bar)} />)}
                  </div>
                  <span className="w-20 text-right text-xs font-medium text-muted-foreground" aria-live="polite">{strength.label}</span>
                </div>
                <ul className="mt-3 grid gap-1.5 text-xs sm:grid-cols-3">
                  {RULES.map((rule) => {
                    const ok = rule.test(next);
                    return (
                      <li key={rule.label} className={cn("flex items-center gap-1.5", ok ? "text-status-success-fg" : "text-muted-foreground")}>
                        <span className={cn("grid size-4 place-items-center rounded-full border", ok ? "border-transparent bg-status-success-bg" : "border-border")}>{ok ? <Check className="size-3" /> : null}</span>
                        {rule.label}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="lg" disabled={!passwordReady || changePassword.isPending}>
                  {changePassword.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}পাসওয়ার্ড আপডেট করুন
                </Button>
              </div>
            </form>
          </SectionCard>
        </div>

        {/* ---------- সাইডবার ---------- */}
        <aside className="space-y-6">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold">অ্যাকাউন্ট সংক্ষেপ</h2>
            <dl className="mt-4 space-y-4">
              {overview.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4" /></span>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="break-words text-sm font-medium">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </section>
          <section className="rounded-2xl border border-border bg-secondary/60 p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-secondary-foreground"><ShieldCheck className="size-4" />নিরাপত্তা পরামর্শ</h2>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted-foreground">
              <li>• অন্য কোনো সাইটের পাসওয়ার্ড এখানে ব্যবহার করবেন না।</li>
              <li>• পাসওয়ার্ড কারও সাথে শেয়ার করবেন না।</li>
              <li>• শেয়ার করা কম্পিউটারে কাজ শেষে লগআউট করুন।</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
