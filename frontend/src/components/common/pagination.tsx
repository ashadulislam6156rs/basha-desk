"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PageMeta } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/ui-language";

type PageItem = number | "start-gap" | "end-gap";

/**
 * দেখানোর পাতার তালিকা (সবসময় একই দৈর্ঘ্যের কাছাকাছি, যাতে বোতাম লাফায় না):
 *   শুরুতে   1 2 3 4 … 10      মাঝে  1 … 4 5 6 … 10      শেষে  1 … 7 8 9 10
 * ৭ বা কম পাতা হলে সবগুলোই দেখায়।
 */
export function pageItems(page: number, totalPages: number): PageItem[] {
  const total = Math.max(totalPages, 1);
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (page <= 3) return [1, 2, 3, 4, "end-gap", total];
  if (page >= total - 2) return [1, "start-gap", total - 3, total - 2, total - 1, total];
  return [1, "start-gap", page - 1, page, page + 1, "end-gap", total];
}

const cell =
  "grid h-9 min-w-9 place-items-center rounded-lg border px-2 text-sm font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60";

type Props = {
  meta: PageMeta;
  onPageChange: (page: number) => void;
  /** ফেচ চলাকালীন বোতাম বন্ধ রাখতে */
  disabled?: boolean;
  /** "১–২০ / মোট ৫০" সারাংশ দেখাবে কি (ডিফল্ট: হ্যাঁ) */
  showSummary?: boolean;
  className?: string;
};

/**
 * সব তালিকার একই পাতা-নম্বর নিয়ন্ত্রণ: ‹ [১] ২ ৩ ৪ … ১০ ›
 * বর্তমান পাতা brand রঙে ভরা; এক পাতা হলে কিছুই দেখায় না।
 */
export function Pagination({ meta, onPageChange, disabled, showSummary = true, className }: Props) {
  const { t } = useT();
  const totalPages = Math.max(meta.totalPages, 1);
  if (meta.total <= 0 || totalPages <= 1) {
    return showSummary && meta.total > 0 ? (
      <div className={cn("border-t border-border px-4 py-3 text-sm text-muted-foreground", className)}>{t(`মোট ${formatNumber(meta.total)}টি`, `${formatNumber(meta.total)} total`)}</div>
    ) : null;
  }
  const from = (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.page * meta.pageSize, meta.total);
  const go = (page: number) => { if (!disabled && page >= 1 && page <= totalPages && page !== meta.page) onPageChange(page); };

  return (
    <nav aria-label={t("পাতা নেভিগেশন", "Pagination")} className={cn("flex flex-col items-center gap-3 border-t border-border px-4 py-3 sm:flex-row sm:justify-between", className)}>
      {showSummary ? (
        <p className="text-sm text-muted-foreground">
          {t(`${formatNumber(meta.total)} টির মধ্যে ${formatNumber(from)}–${formatNumber(to)}`, `${formatNumber(from)}–${formatNumber(to)} of ${formatNumber(meta.total)}`)}
        </p>
      ) : <span />}
      <ul className="flex flex-wrap items-center justify-center gap-1.5">
        <li>
          <button type="button" aria-label={t("আগের পাতা", "Previous page")} disabled={disabled || !meta.hasPreviousPage} onClick={() => go(meta.page - 1)} className={cn(cell, "border-border bg-card text-muted-foreground shadow-xs hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40")}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
        </li>
        {pageItems(meta.page, totalPages).map((item) =>
          typeof item === "number" ? (
            <li key={item}>
              <button
                type="button"
                aria-label={t(`পাতা ${formatNumber(item)}`, `Page ${formatNumber(item)}`)}
                aria-current={item === meta.page ? "page" : undefined}
                disabled={disabled && item !== meta.page}
                onClick={() => go(item)}
                className={cn(cell, item === meta.page ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-card text-foreground shadow-xs hover:border-primary/40 hover:bg-muted disabled:opacity-50")}
              >
                {formatNumber(item)}
              </button>
            </li>
          ) : (
            <li key={item} aria-hidden="true" className="grid h-9 min-w-6 place-items-center text-sm text-muted-foreground">…</li>
          ),
        )}
        <li>
          <button type="button" aria-label={t("পরের পাতা", "Next page")} disabled={disabled || !meta.hasNextPage} onClick={() => go(meta.page + 1)} className={cn(cell, "border-border bg-card text-muted-foreground shadow-xs hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40")}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </li>
      </ul>
    </nav>
  );
}
