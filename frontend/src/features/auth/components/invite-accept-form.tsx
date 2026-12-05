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
import { useT } from "@/lib/ui-language";
import { BrandLogo } from "@/components/server/brand-logo";

export function InviteAcceptForm() {
  const router = useRouter();
  const { t } = useT();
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
      toast.error(t("এই setup link-টি অসম্পূর্ণ", "This setup link is incomplete"));
      return;
    }
    if (password !== confirmPassword) {
      toast.error(t("দুটি password মিলছে না", "The two passwords do not match"));
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      toast.error(t("Password ৭২ byte-এর মধ্যে হতে হবে", "Password must be within 72 bytes"));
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
      toast.success(ownerFlow ? t("Owner password সেট হয়েছে", "Owner password has been set") : t("Invitation গ্রহণ করা হয়েছে", "Invitation accepted"));
    } catch (error) {
      toast.error(t("Link ব্যবহার করা যায়নি", "Could not use the link"), {
        description: error instanceof ApiError ? error.message : t("Link-এর মেয়াদ শেষ বা এটি আগে ব্যবহার করা হয়েছে।", "The link has expired or was already used."),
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
            <div><p className="text-sm font-semibold text-primary">PASSWORD UPDATED</p><h1 className="mt-1 font-brand text-2xl">{t("Password সেট হয়েছে", "Password has been set")}</h1><p className="mt-2 text-sm text-muted-foreground">{t("এখন নতুন password দিয়ে workspace-এ login করুন।", "Now log in to the workspace with your new password.")}</p></div>
            <Button className="w-full" onClick={() => router.replace("/login")}>{t("Workspace login-এ যান", "Go to workspace login")} <ShieldCheck aria-hidden="true" /></Button>
          </div>
        ) : !ready ? (
          <p className="text-sm text-muted-foreground">{t("Link যাচাই হচ্ছে…", "Verifying link…")}</p>
        ) : !token ? (
          <div className="space-y-4"><h1 className="font-brand text-2xl">{t("Setup link পাওয়া যায়নি", "Setup link not found")}</h1><p className="text-sm text-muted-foreground">{t("Invite link সম্পূর্ণভাবে খুলুন। প্রয়োজনে workspace admin-এর কাছে নতুন link চান।", "Open the invite link in full. If needed, ask your workspace admin for a new link.")}</p><Link className="text-sm font-medium text-primary hover:underline" href="/login">{t("Login-এ ফিরুন", "Back to login")}</Link></div>
        ) : (
          <form className="space-y-5" onSubmit={submit}>
            <div><p className="text-sm font-semibold text-primary">{ownerFlow ? "OWNER ACCOUNT" : "WORKSPACE INVITATION"}</p><h1 className="mt-1 font-brand text-2xl">{ownerFlow ? t("নতুন password সেট করুন", "Set a new password") : t("Workspace invitation গ্রহণ করুন", "Accept workspace invitation")}</h1><p className="mt-2 text-sm text-muted-foreground">{t("কমপক্ষে ১২ অক্ষরের একটি password দিন।", "Enter a password of at least 12 characters.")}</p></div>
            {!ownerFlow ? <FormField id="invite-name" label={t("আপনার নাম", "Your name")} required><Input id="invite-name" autoComplete="name" placeholder={t("আপনার পূর্ণ নাম", "Your full name")} value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} required /></FormField> : null}
            <FormField id="invite-password" label={t("নতুন password", "New password")} required><Input id="invite-password" type="password" autoComplete="new-password" placeholder={t("কমপক্ষে ১২ অক্ষর", "At least 12 characters")} value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={200} required /></FormField>
            <FormField id="invite-confirm-password" label={t("আবার password লিখুন", "Re-enter password")} required><Input id="invite-confirm-password" type="password" autoComplete="new-password" placeholder={t("একই password আবার লিখুন", "Enter the same password again")} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={12} maxLength={200} required /></FormField>
            <CardContent className="rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">{t("Password update হলে এই account-এর আগের session-গুলো বাতিল হবে।", "Updating the password will end this account's previous sessions.")}</CardContent>
            <Button type="submit" className="w-full" size="lg" disabled={submitting}>{submitting ? t("Password update হচ্ছে…", "Updating password…") : t("Password সেট করুন", "Set password")}<ShieldCheck aria-hidden="true" /></Button>
          </form>
        )}
      </Card>
    </div>
  );
}
