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
import { queryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";
import { listInvoices, type InvoiceListItem } from "../api/invoices.api";

const STATUS_FILTERS = [
  { value: undefined, label: "সব" },
  { value: "unpaid", label: "অপরিশোধিত" },
  { value: "OVERDUE", label: "বকেয়া" },
  { value: "PARTIALLY_PAID", label: "আংশিক" },
  { value: "PAID", label: "পরিশোধিত" },
  { value: "DRAFT", label: "খসড়া" },
  { value: "VOID", label: "বাতিল" },
] as const;

/**
 * Invoice তালিকা (AppFlow §4.7) — নতুন তালিকা পেজের নমুনা:
 * useListParams (URL state) + useQuery + DataTable + StatusPill + Money।
 */
export function InvoiceList() {
  const { locale } = useWorkspace();
  const list = useListParams({ sort: "dueDate", order: "desc" }, ["status", "month", "propertyId", "renterId"]);
  const query = useQuery({
    queryKey: queryKeys.invoices.list(list.params),
    queryFn: () => listInvoices(list.params),
    placeholderData: keepPreviousData,
  });

  const columns: Column<InvoiceListItem>[] = [
    { key: "number", header: "নম্বর", sortKey: "number", cell: (i) => <span className="font-mono text-xs">{i.number ?? "খসড়া"}</span>, hideOnMobile: true },
    {
      key: "renter",
      header: "ভাড়াটিয়া",
      cell: (i) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{i.renter.fullName}</p>
          <p className="truncate text-xs text-muted-foreground">{i.property.name}</p>
        </div>
      ),
      hideOnMobile: true,
    },
    { key: "period", header: "মেয়াদ", sortKey: "periodStart", cell: (i) => `${formatDateShort(i.periodStart, locale)} – ${formatDateShort(i.periodEnd, locale)}` },
    { key: "due", header: "শেষ তারিখ", sortKey: "dueDate", cell: (i) => formatDateShort(i.dueDate, locale) },
    { key: "status", header: "অবস্থা", cell: (i) => <StatusPill kind="invoice" status={i.status} /> },
    { key: "total", header: "মোট", align: "right", sortKey: "total", cell: (i) => <Money value={i.total} locale={locale} /> },
    {
      key: "balance",
      header: "বাকি",
      align: "right",
      cell: (i) => <Money value={i.balanceDue} locale={locale} tone={["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(i.status) && Number(i.balanceDue) > 0 ? "due" : "muted"} />,
    },
  ];

  const totals = query.data?.totals;

  return (
    <>
      <PageHeader title="ইনভয়েস" description="মাসিক ভাড়া ও অন্যান্য বিল" />

      {totals && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          {[
            { label: "মোট বিল", value: totals.billed },
            { label: "আদায়", value: totals.paid },
            { label: "বাকি", value: totals.due, due: true },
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
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="অবস্থা অনুযায়ী ফিল্টার">
          {STATUS_FILTERS.map((f) => {
            const active = list.params.status === f.value;
            return (
              <button
                key={f.label}
                type="button"
                aria-pressed={active}
                onClick={() => list.update({ status: f.value })}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm transition-colors",
                  active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted",
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <SearchInput value={list.params.search} onChange={(search) => list.update({ search })} placeholder="নম্বর বা ভাড়াটিয়ার নাম…" />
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
            <span className="font-mono text-xs font-normal text-muted-foreground">{i.number ?? "খসড়া"}</span>
          </span>
        )}
        empty={
          <EmptyState
            icon={ReceiptText}
            title="এই ফিল্টারে কোনো ইনভয়েস নেই"
            description="ফিল্টার বদলান, অথবা চুক্তি চালু হলে মাসিক ইনভয়েস নিজে থেকে তৈরি হবে।"
          />
        }
      />
    </>
  );
}
