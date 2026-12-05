import { CircleAlert, Inbox, RotateCcw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/error-messages";
import { ApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/ui-language";

/** UI Spec §6.9: আইকন (48px, muted) + শিরোনাম + বর্ণনা + প্রধান CTA */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-14 text-center", className)}>
      <Icon aria-hidden="true" className="size-12 text-muted-foreground/60" strokeWidth={1.5} />
      <h3 className="mt-2 text-base font-semibold">{title}</h3>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** UI Spec §6.9: আইকন (danger) + বার্তা + [আবার চেষ্টা] + error ID */
export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const { t } = useT();
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return (
    <div role="alert" className={cn("flex flex-col items-center justify-center gap-2 px-6 py-14 text-center", className)}>
      <CircleAlert aria-hidden="true" className="size-12 text-status-danger-fg" strokeWidth={1.5} />
      <h3 className="mt-2 text-base font-semibold">{t("তথ্য আনা যায়নি", "Could not load data")}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="outline" className="mt-3" onClick={onRetry}>
          <RotateCcw aria-hidden="true" /> {t("আবার চেষ্টা করুন", "Try again")}
        </Button>
      )}
      {requestId && <p className="mt-2 font-mono text-xs text-muted-foreground">Error ID: {requestId}</p>}
    </div>
  );
}
