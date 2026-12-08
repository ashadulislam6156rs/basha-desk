"use client";

import { usePlatformAuth } from "../hooks/use-platform-auth";

export function PlatformProfile() {
  const { user } = usePlatformAuth();
  if (!user) return null;

  const rows = [
    ["নাম", user.name],
    ["ইমেইল", user.email],
    ["ভূমিকা", user.role === "SUPER_ADMIN" ? "সুপার অ্যাডমিন" : user.role.replaceAll("_", " ")],
    ["অ্যাক্সেস", user.isSuperAdmin ? "পূর্ণ অ্যাক্সেস" : "ভূমিকা-ভিত্তিক অনুমতি"],
  ];

  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-4 rounded-2xl bg-primary p-6 text-primary-foreground">
        <span aria-hidden="true" className="grid size-16 place-items-center rounded-full bg-primary-foreground/15 text-2xl font-semibold">{user.name.trim().charAt(0).toUpperCase()}</span>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold">{user.name}</h1>
          <p className="truncate text-sm opacity-80">{user.email}</p>
        </div>
      </div>
      <dl className="divide-y divide-border rounded-2xl border border-border bg-background">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 px-5 py-4 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="truncate font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
