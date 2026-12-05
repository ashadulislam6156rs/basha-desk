"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ReceiptText } from "lucide-react";
import { DataTable, type Column } from "@/components/common/data-table";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { SearchInput } from "@/components/common/search-input";
import { EmptyState } from "@/components/common/states";
import { StatusPill } from "@/components/common/status-pill";
import { Card, CardContent } from "@/components/ui/card";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { useListParams } from "@/hooks/use-list-params";
import { formatDateShort } from "@/lib/format";
import { useT } from "@/lib/ui-language";
import { queryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";
import { listInvoices, type InvoiceListItem } from "../api/invoices.api";

const STATUS_FILTERS = [
  { value: undefined, label: ["সব", "All"] },
  { value: "unpaid", label: ["অপরিশোধিত", "Unpaid"] },
  { value: "OVERDUE", label: ["বকেয়া", "Overdue"] },
  { value: "PARTIALLY_PAID", label: ["আংশিক", "Partial"] },
  { value: "PAID", label: ["পরিশোধিত", "Paid"] },
  { value: "DRAFT", label: ["খসড়া", "Draft"] },
  { value: "VOID", label: ["বাতিল", "Void"] },
] as const;

/**
 * Invoice তালিকা (AppFlow §4.7) — নতুন তালিকা পেজের নমুনা:
 * useListParams (URL state) + useQuery + DataTable + StatusPill + Money।
 */
export function InvoiceList() {
  const { locale } = useWorkspace();
  const { t } = useT();
  const list = useListParams({ sort: "dueDate", order: "desc" }, ["status", "month", "propertyId", "renterId"]);
  const query = useQuery({
    queryKey: queryKeys.invoices.list(list.params),
    queryFn: () => listInvoices(list.params),
    placeholderData: keepPreviousData,
  });

  const columns: Column<InvoiceListItem>[] = [
    { key: "number", header: t("নম্বর", "Number"), sortKey: "number", cell: (i) => <span className="font-mono text-xs">{i.number ?? t("খসড়া", "Draft")}</span>, hideOnMobile: true },
    {
      key: "renter",
      header: t("ভাড়াটিয়া", "Renter"),
      cell: (i) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{i.renter.fullName}</p>
          <p className="truncate text-xs text-muted-foreground">{i.property.name}</p>
        </div>
      ),
      hideOnMobile: true,
    },
    { key: "period", header: t("মেয়াদ", "Period"), sortKey: "periodStart", cell: (i) => `${formatDateShort(i.periodStart, locale)} – ${formatDateShort(i.periodEnd, locale)}` },
    { key: "due", header: t("শেষ তারিখ", "Due date"), sortKey: "dueDate", cell: (i) => formatDateShort(i.dueDate, locale) },
    { key: "status", header: t("অবস্থা", "Status"), cell: (i) => <StatusPill kind="invoice" status={i.status} /> },
    { key: "total", header: t("মোট", "Total"), align: "right", sortKey: "total", cell: (i) => <Money value={i.total} locale={locale} /> },
    {
      key: "balance",
      header: t("বাকি", "Balance"),
      align: "right",
      cell: (i) => <Money value={i.balanceDue} locale={locale} tone={["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(i.status) && Number(i.balanceDue) > 0 ? "due" : "muted"} />,
    },
  ];

  const totals = query.data?.totals;

  return (
    <>
      <PageHeader title={t("ইনভয়েস", "Invoices")} description={t("মাসিক ভাড়া ও অন্যান্য বিল", "Monthly rent and other bills")} />

      {totals && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          {[
            { label: t("মোট বিল", "Total billed"), value: totals.billed },
            { label: t("আদায়", "Collected"), value: totals.paid },
            { label: t("বাকি", "Due"), value: totals.due, due: true },
          ].map((t) => (
            <Card key={t.label} size="sm">
              <CardContent>
                <p className="text-xs text-muted-foreground">{t.label}</p>
                <Money value={t.value} locale={locale} className="text-lg font-semibold" tone={t.due && Number(t.value) > 0 ? "due" : undefined} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("অবস্থা অনুযায়ী ফিল্টার", "Filter by status")}>
          {STATUS_FILTERS.map((f) => {
            const active = list.params.status === f.value;
            return (
              <button
                key={f.label[0]}
                type="button"
                aria-pressed={active}
                onClick={() => list.update({ status: f.value })}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm transition-colors",
                  active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted",
                )}
              >
                {t(f.label[0], f.label[1])}
              </button>
            );
          })}
        </div>
        <SearchInput value={list.params.search} onChange={(search) => list.update({ search })} placeholder={t("নম্বর বা ভাড়াটিয়ার নাম…", "Number or renter name…")} />
      </div>

      <DataTable
        columns={columns}
        rows={query.data?.data}
        rowKey={(i) => i.id}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        meta={query.data?.meta}
        onPageChange={list.setPage}
        sort={list.params.sort}
        order={list.params.order}
        onSort={list.toggleSort}
        mobileTitle={(i) => (
          <span className="flex items-center justify-between gap-2">
            <span className="truncate">{i.renter.fullName}</span>
            <span className="font-mono text-xs font-normal text-muted-foreground">{i.number ?? t("খসড়া", "Draft")}</span>
          </span>
        )}
        empty={
          <EmptyState
            icon={ReceiptText}
            title={t("এই ফিল্টারে কোনো ইনভয়েস নেই", "No invoices match this filter")}
            description={t("ফিল্টার বদলান, অথবা চুক্তি চালু হলে মাসিক ইনভয়েস নিজে থেকে তৈরি হবে।", "Change the filter, or monthly invoices will be created automatically once an agreement is active.")}
          />
        }
      />
    </>
  );
}
