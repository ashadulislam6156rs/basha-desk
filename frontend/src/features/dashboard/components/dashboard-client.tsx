"use client";

import { useQuery } from "@tanstack/react-query";
import { AlarmClock, Building2, DoorOpen, FileText, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { formatNumber } from "@/lib/format";
import { queryKeys } from "@/lib/query/query-keys";
import { useT } from "@/lib/ui-language";
import { getPropertyCount, getRunningAgreementCount, getSpaceSummary, getUnpaidSummary } from "../api/dashboard.api";

export function DashboardClient() {
  const { user, can, locale } = useWorkspace();
  const { t } = useT();

  const properties = useQuery({ queryKey: queryKeys.dashboard.properties(), queryFn: getPropertyCount, enabled: can("property.view") });
  const spaces = useQuery({ queryKey: queryKeys.dashboard.spaces(), queryFn: getSpaceSummary, enabled: can("space.view") });
  const agreements = useQuery({ queryKey: queryKeys.dashboard.agreements(), queryFn: getRunningAgreementCount, enabled: can("agreement.view") });
  const unpaid = useQuery({ queryKey: queryKeys.dashboard.unpaid(), queryFn: getUnpaidSummary, enabled: can("invoice.view") });

  return (
    <>
      <PageHeader title={t(`স্বাগতম, ${user?.name ?? ""}`, `Welcome, ${user?.name ?? ""}`)} description={t("আপনার সম্পত্তি ও আদায়ের সারসংক্ষেপ", "Summary of your properties and collections")} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {can("property.view") && (
          <Kpi icon={Building2} label={t("মোট সম্পত্তি", "Total properties")} href="/properties" loading={properties.isLoading} value={formatNumber(properties.data, locale)} />
        )}
        {can("space.view") && (
          <Kpi
            icon={DoorOpen}
            label={t("খালি ইউনিট", "Vacant units")}
            href="/spaces?status=VACANT"
            loading={spaces.isLoading}
            value={spaces.data ? `${formatNumber(spaces.data.vacant, locale)} / ${formatNumber(spaces.data.all, locale)}` : "—"}
            hint={spaces.data ? t(`${formatNumber(spaces.data.occupied, locale)} টি ভাড়া দেওয়া`, `${formatNumber(spaces.data.occupied, locale)} rented out`) : undefined}
          />
        )}
        {can("agreement.view") && (
          <Kpi icon={FileText} label={t("চলমান চুক্তি", "Active agreements")} href="/agreements?status=running" loading={agreements.isLoading} value={formatNumber(agreements.data, locale)} />
        )}
        {can("invoice.view") && (
          <Kpi
            icon={AlarmClock}
            label={t("মোট বকেয়া", "Total due")}
            href="/invoices?status=unpaid"
            loading={unpaid.isLoading}
            value={<Money value={unpaid.data?.due} locale={locale} tone={unpaid.data && Number(unpaid.data.due) > 0 ? "due" : undefined} />}
            hint={unpaid.data ? t(`${formatNumber(unpaid.data.count, locale)} টি ইনভয়েস, ${formatNumber(unpaid.data.overdue, locale)} টি মেয়াদোত্তীর্ণ`, `${formatNumber(unpaid.data.count, locale)} invoices, ${formatNumber(unpaid.data.overdue, locale)} overdue`) : undefined}
          />
        )}
      </div>
    </>
  );
}

/** UI Spec §6.5: শিরোনাম (muted) + বড় মান; ক্লিকযোগ্য হলে hover ছায়া ও focus ring */
function Kpi({ icon: Icon, label, value, hint, href, loading }: { icon: LucideIcon; label: string; value: ReactNode; hint?: string; href: string; loading?: boolean }) {
  return (
    <Link href={href} className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <Card className="h-full transition-shadow hover:shadow-md">
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">{label}</p>
            <Icon aria-hidden="true" className="size-5 text-primary" />
          </div>
          {loading ? <Skeleton className="h-7 w-28" /> : <p className="text-2xl font-bold tabular-nums">{value}</p>}
          {hint && !loading && <p className="text-xs text-muted-foreground">{hint}</p>}
        </CardContent>
      </Card>
    </Link>
  );
}
