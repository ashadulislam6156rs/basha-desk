"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useT } from "@/lib/ui-language";
import { useWorkspace } from "../use-workspace";

export function ProfilePage() {
  const { t, language } = useT();
  const { user, tenant, membership } = useWorkspace();
  const role = language === "en" ? membership?.role.nameEn : membership?.role.nameBn;
  const rows: Array<[string, string]> = [
    [t("নাম", "Name"), user?.name ?? "—"],
    ["Email", user?.email ?? "—"],
    ["Phone", user?.phone ?? "—"],
    ["Role", role ?? membership?.role.nameEn ?? "—"],
    ["Workspace", tenant?.name ?? "—"],
    [t("সাইট", "Host"), tenant?.resolvedHost ?? "—"],
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">{t("প্রোফাইল", "Profile")}</h1>
      <Card>
        <CardHeader><CardTitle>{user?.name}</CardTitle><CardDescription>{t("আপনার account ও workspace-এর তথ্য।", "Your account and workspace details.")}</CardDescription></CardHeader>
        <CardContent><dl className="grid gap-3 text-sm sm:grid-cols-2">{rows.map(([label, value]) => <div key={label} className="rounded-xl bg-muted/50 p-4"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-medium">{value}</dd></div>)}</dl></CardContent>
      </Card>
    </div>
  );
}
