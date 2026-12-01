"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { apiClient, persistDevelopmentTenantSlug } from "@/lib/api/axios-instance";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FormField } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { BrandLogo } from "@/components/server/brand-logo";

export function InviteAcceptForm() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [workspace, setWorkspace] = useState("");
  const [ownerFlow, setOwnerFlow] = useState(false);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(window.location.hash.slice(1));
    setWorkspace(params.get("workspace") ?? "");
    setOwnerFlow(params.get("flow") === "owner");
    setReady(true);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      toast.error("এই setup link-টি অসম্পূর্ণ");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("দুটি password মিলছে না");
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      toast.error("Password ৭২ byte-এর মধ্যে হতে হবে");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post("/access/invites/accept", {
        token,
        password,
        ...(!ownerFlow ? { name: name.trim() } : {}),
      }, {
        headers: workspace ? { "X-Tenant-Slug": workspace } : undefined,
      });
      if (workspace) persistDevelopmentTenantSlug(workspace);
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
      setAccepted(true);
      toast.success(ownerFlow ? "Owner password সেট হয়েছে" : "Invitation গ্রহণ করা হয়েছে");
    } catch (error) {
      toast.error("Link ব্যবহার করা যায়নি", {
        description: error instanceof ApiError ? error.message : "Link-এর মেয়াদ শেষ বা এটি আগে ব্যবহার করা হয়েছে।",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-muted/40 p-4">
      <Card className="w-full max-w-lg overflow-visible p-6 sm:p-8">
        <div className="mb-7 flex items-center justify-between gap-4">
          <BrandLogo priority className="w-44" />
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><KeyRound aria-hidden="true" className="size-5" /></span>
        </div>
        {accepted ? (
          <div className="space-y-5">
            <div><p className="text-sm font-semibold text-primary">PASSWORD UPDATED</p><h1 className="mt-1 font-brand text-2xl">Password সেট হয়েছে</h1><p className="mt-2 text-sm text-muted-foreground">এখন নতুন password দিয়ে workspace-এ login করুন।</p></div>
            <Button className="w-full" onClick={() => router.replace("/login")}>Workspace login-এ যান <ShieldCheck aria-hidden="true" /></Button>
          </div>
        ) : !ready ? (
          <p className="text-sm text-muted-foreground">Link যাচাই হচ্ছে…</p>
        ) : !token ? (
          <div className="space-y-4"><h1 className="font-brand text-2xl">Setup link পাওয়া যায়নি</h1><p className="text-sm text-muted-foreground">Invite link সম্পূর্ণভাবে খুলুন। প্রয়োজনে workspace admin-এর কাছে নতুন link চান।</p><Link className="text-sm font-medium text-primary hover:underline" href="/login">Login-এ ফিরুন</Link></div>
        ) : (
          <form className="space-y-5" onSubmit={submit}>
            <div><p className="text-sm font-semibold text-primary">{ownerFlow ? "OWNER ACCOUNT" : "WORKSPACE INVITATION"}</p><h1 className="mt-1 font-brand text-2xl">{ownerFlow ? "নতুন password সেট করুন" : "Workspace invitation গ্রহণ করুন"}</h1><p className="mt-2 text-sm text-muted-foreground">কমপক্ষে ১২ অক্ষরের একটি password দিন।</p></div>
            {!ownerFlow ? <FormField id="invite-name" label="আপনার নাম" required><Input id="invite-name" autoComplete="name" placeholder="আপনার পূর্ণ নাম" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} required /></FormField> : null}
            <FormField id="invite-password" label="নতুন password" required><Input id="invite-password" type="password" autoComplete="new-password" placeholder="কমপক্ষে ১২ অক্ষর" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={200} required /></FormField>
            <FormField id="invite-confirm-password" label="আবার password লিখুন" required><Input id="invite-confirm-password" type="password" autoComplete="new-password" placeholder="একই password আবার লিখুন" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={12} maxLength={200} required /></FormField>
            <CardContent className="rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">Password update হলে এই account-এর আগের session-গুলো বাতিল হবে।</CardContent>
            <Button type="submit" className="w-full" size="lg" disabled={submitting}>{submitting ? "Password update হচ্ছে…" : "Password সেট করুন"}<ShieldCheck aria-hidden="true" /></Button>
          </form>
        )}
      </Card>
    </div>
  );
}
