"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PageMeta } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/ui-language";
import { EmptyState, ErrorState } from "./states";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** টাকা/সংখ্যা ডানে */
  align?: "left" | "right";
  /** backend এর sort key (না দিলে sort নেই) */
  sortKey?: string;
  className?: string;
  /** মোবাইল কার্ডে দেখাবে না */
  hideOnMobile?: boolean;
};

type Props<T> = {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  meta?: PageMeta;
  onPageChange?: (page: number) => void;
  sort?: string;
  order?: "asc" | "desc";
  onSort?: (key: string) => void;
  onRowClick?: (row: T) => void;
  /** খালি অবস্থা (UI Spec §6.9) */
  empty?: ReactNode;
  /** মোবাইল কার্ডের শিরোনাম (সাধারণত নাম/কোড) */
  mobileTitle?: (row: T) => ReactNode;
};

/**
 * UI Spec §6.3: sticky header, hover, loading (৫ সারি skeleton), empty, error (retry),
 * মোবাইলে কার্ড তালিকা, টাকা ডানে tabular-nums, server-side sort/pagination।
 */
export function DataTable<T>({ columns, rows, rowKey, isLoading, error, onRetry, meta, onPageChange, sort, order, onSort, onRowClick, empty, mobileTitle }: Props<T>) {
  const { t } = useT();
  if (error && !rows) return <ErrorState error={error} onRetry={onRetry} />;

  const loading = isLoading && !rows;
  const isEmpty = !loading && rows && rows.length === 0;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {/* ডেস্কটপ টেবিল */}
      <div className="hidden md:block">
        <Table>
          <TableHeader className="sticky top-0 z-[1] bg-muted/60 backdrop-blur">
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.key} className={cn(c.align === "right" && "text-right", c.className)} aria-sort={c.sortKey && sort === c.sortKey ? (order === "asc" ? "ascending" : "descending") : undefined}>
                  {c.sortKey && onSort ? (
                    <button type="button" onClick={() => onSort(c.sortKey!)} className={cn("inline-flex items-center gap-1 hover:text-foreground", c.align === "right" && "flex-row-reverse")}>
                      {c.header}
                      {sort === c.sortKey ? (
                        order === "asc" ? <ArrowUp aria-hidden="true" className="size-3.5" /> : <ArrowDown aria-hidden="true" className="size-3.5" />
                      ) : (
                        <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-40" />
                      )}
                    </button>
                  ) : (
                    c.header
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading &&
              Array.from({ length: 5 }, (_, i) => (
                <TableRow key={`sk-${i}`}>
                  {columns.map((c) => (
                    <TableCell key={c.key}>
                      <Skeleton className={cn("h-4", c.align === "right" ? "ml-auto w-20" : "w-3/4")} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            {rows?.map((row) => (
              <TableRow
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(onRowClick && "cursor-pointer")}
              >
                {columns.map((c) => (
                  <TableCell key={c.key} className={cn(c.align === "right" && "text-right tabular-nums", c.className)}>
                    {c.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* মোবাইল কার্ড তালিকা */}
      <ul className="divide-y divide-border md:hidden">
        {loading &&
          Array.from({ length: 5 }, (_, i) => (
            <li key={`skm-${i}`} className="space-y-2 p-4">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </li>
          ))}
        {rows?.map((row) => (
          <li key={rowKey(row)}>
            <div
              role={onRowClick ? "button" : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={onRowClick ? (e) => (e.key === "Enter" || e.key === " ") && onRowClick(row) : undefined}
              className={cn("space-y-1.5 p-4", onRowClick && "cursor-pointer active:bg-muted/60")}
            >
              {mobileTitle && <div className="font-semibold">{mobileTitle(row)}</div>}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                {columns
                  .filter((c) => !c.hideOnMobile)
                  .map((c) => (
                    <div key={c.key} className="contents">
                      <dt className="text-muted-foreground">{c.header}</dt>
                      <dd className={cn("min-w-0", c.align === "right" && "text-right tabular-nums")}>{c.cell(row)}</dd>
                    </div>
                  ))}
              </dl>
            </div>
          </li>
        ))}
      </ul>

      {isEmpty && (empty ?? <EmptyState title={t("কিছু পাওয়া যায়নি", "Nothing found")} description={t("ফিল্টার বদলে আবার চেষ্টা করুন।", "Change the filters and try again.")} />)}

      {meta && meta.total > 0 && onPageChange && <Pagination meta={meta} onPageChange={onPageChange} />}
    </div>
  );
}

export function Pagination({ meta, onPageChange }: { meta: PageMeta; onPageChange: (page: number) => void }) {
  const { t } = useT();
  const from = (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.page * meta.pageSize, meta.total);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm">
      <p className="text-muted-foreground">
        {t(`${formatNumber(meta.total)} টির মধ্যে ${formatNumber(from)}–${formatNumber(to)}`, `${formatNumber(from)}–${formatNumber(to)} of ${formatNumber(meta.total)}`)}
      </p>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon-sm" aria-label={t("আগের পাতা", "Previous page")} disabled={!meta.hasPreviousPage} onClick={() => onPageChange(meta.page - 1)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span className="px-2 tabular-nums">
          {formatNumber(meta.page)} / {formatNumber(Math.max(meta.totalPages, 1))}
        </span>
        <Button variant="outline" size="icon-sm" aria-label={t("পরের পাতা", "Next page")} disabled={!meta.hasNextPage} onClick={() => onPageChange(meta.page + 1)}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
