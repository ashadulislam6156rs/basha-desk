import { formatMoney, type AppLocale } from "@/lib/format";
import { cn } from "@/lib/utils";

/** টাকা: tabular figures, ডানে-সারিবদ্ধ যোগ্য (UI Spec §1.4, §6.3)। */
export function Money({ value, locale = "bn", className, tone }: { value: string | number | null | undefined; locale?: AppLocale; className?: string; tone?: "due" | "muted" }) {
  return (
    <span
      className={cn(
        "font-latin whitespace-nowrap tabular-nums",
        locale === "bn" && "font-bangla",
        tone === "due" && "font-semibold text-status-danger-fg",
        tone === "muted" && "text-muted-foreground",
        className,
      )}
    >
      {formatMoney(value, locale)}
    </span>
  );
}
