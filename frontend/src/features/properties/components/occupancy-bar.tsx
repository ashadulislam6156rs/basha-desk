import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SpaceCounts } from "../api/properties.api";

const SEGMENTS = [
  { key: "OCCUPIED", label: "ভাড়া দেওয়া", className: "bg-status-success-fg" },
  { key: "RESERVED", label: "রিজার্ভড", className: "bg-status-warning-fg" },
  { key: "VACANT", label: "খালি", className: "bg-status-info-fg/70" },
  {
    key: "MAINTENANCE",
    label: "মেইনটেন্যান্স",
    className: "bg-status-neutral-fg/50",
  },
] as const;

/** ইউনিটের অবস্থা অনুযায়ী ভাগ করা বার + লেজেন্ড */
export function OccupancyBar({
  counts,
  showLegend = true,
  className,
}: {
  counts: SpaceCounts;
  showLegend?: boolean;
  className?: string;
}) {
  const rate = counts.total
    ? Math.round((counts.OCCUPIED / counts.total) * 100)
    : 0;
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-muted-foreground">ভাড়া দেওয়া</span>
        <span className="font-semibold tabular-nums">
          {formatNumber(counts.OCCUPIED)}/{formatNumber(counts.total)}
          <span className="ml-1.5 font-normal text-muted-foreground">
            ({formatNumber(rate)}%)
          </span>
        </span>
      </div>
      <div
        className="flex h-2 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={SEGMENTS.map((s) => `${s.label} ${counts[s.key]}`).join(
          ", ",
        )}
      >
        {counts.total > 0 &&
          SEGMENTS.map((s) =>
            counts[s.key] > 0 ? (
              <span
                key={s.key}
                className={s.className}
                style={{ width: `${(counts[s.key] / counts.total) * 100}%` }}
              />
            ) : null,
          )}
      </div>
      {showLegend && (
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {SEGMENTS.map((s) => (
            <li key={s.key} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn("size-2 rounded-full", s.className)}
              />
              {s.label} {formatNumber(counts[s.key])}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
