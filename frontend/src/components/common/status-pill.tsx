import {
  AlarmClock,
  Ban,
  Bookmark,
  CircleCheck,
  CircleDotDashed,
  DoorOpen,
  File,
  FileCheck,
  FilePen,
  FileText,
  FileX,
  Hourglass,
  UserCheck,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

// UI Spec §2.3: domain status → রঙ, আইকন, বাংলা লেবেল
type Variant = "success" | "warning" | "danger" | "info" | "neutral";
type StatusDef = { variant: Variant; icon: LucideIcon; label: string };

const STATUS: Record<string, Record<string, StatusDef>> = {
  space: {
    VACANT: { variant: "info", icon: DoorOpen, label: "খালি" },
    OCCUPIED: { variant: "success", icon: UserCheck, label: "ভাড়া দেওয়া" },
    RESERVED: { variant: "warning", icon: Bookmark, label: "রিজার্ভড" },
    MAINTENANCE: { variant: "neutral", icon: Wrench, label: "মেইনটেন্যান্স" },
  },
  invoice: {
    DRAFT: { variant: "neutral", icon: FilePen, label: "খসড়া" },
    ISSUED: { variant: "info", icon: FileText, label: "ইস্যু হয়েছে" },
    PARTIALLY_PAID: { variant: "warning", icon: CircleDotDashed, label: "আংশিক পরিশোধ" },
    PAID: { variant: "success", icon: CircleCheck, label: "পরিশোধিত" },
    OVERDUE: { variant: "danger", icon: AlarmClock, label: "বকেয়া" },
    VOID: { variant: "neutral", icon: Ban, label: "বাতিল" },
  },
  agreement: {
    DRAFT: { variant: "neutral", icon: File, label: "খসড়া" },
    ACTIVE: { variant: "success", icon: FileCheck, label: "চলমান" },
    ENDING: { variant: "warning", icon: Hourglass, label: "শেষের পথে" },
    ENDED: { variant: "neutral", icon: FileX, label: "শেষ" },
    CANCELLED: { variant: "danger", icon: Ban, label: "বাতিল" },
  },
};

const VARIANT_CLASS: Record<Variant, string> = {
  success: "bg-status-success-bg text-status-success-fg",
  warning: "bg-status-warning-bg text-status-warning-fg",
  danger: "bg-status-danger-bg text-status-danger-fg",
  info: "bg-status-info-bg text-status-info-fg",
  neutral: "bg-status-neutral-bg text-status-neutral-fg",
};

export type StatusKind = keyof typeof STATUS;

export function statusLabel(kind: StatusKind, status: string) {
  return STATUS[kind]?.[status]?.label ?? status;
}

/** আইকন + লেবেল, radius full (UI Spec §6.4)। অজানা status হলে neutral। */
export function StatusPill({ kind, status, className }: { kind: StatusKind; status: string; className?: string }) {
  const def = STATUS[kind]?.[status] ?? { variant: "neutral" as const, icon: File, label: status };
  const Icon = def.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", VARIANT_CLASS[def.variant], className)}>
      <Icon aria-hidden="true" className="size-3.5" />
      {def.label}
    </span>
  );
}
