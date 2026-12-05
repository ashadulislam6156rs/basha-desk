"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Money } from "@/components/common/money";
import { StatusPill, statusLabel } from "@/components/common/status-pill";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { errorMessage } from "@/lib/api/error-messages";
import { formatDateTime, formatNumber } from "@/lib/format";
import { queryKeys } from "@/lib/query/query-keys";
import {
  SPACE_ACTIONS,
  spaceLabel,
  archiveSpace,
  changeSpaceStatus,
  deleteSpace,
  floorName,
  restoreSpace,
  type Space,
  type SpaceAction,
} from "../api/spaces.api";
import { SpaceFormDialog } from "./space-form-dialog";

type Pending = { kind: "status"; action: SpaceAction } | { kind: "archive" } | { kind: "restore" } | { kind: "delete" };

/** ইউনিটের বিস্তারিত + কাজ (সম্পাদনা, status বদল, আর্কাইভ/মোছা)। তালিকা ও property ডিটেইল দুটোই এটা খোলে। */
export function SpaceSheet({ space, onOpenChange }: { space: Space | null; onOpenChange: (open: boolean) => void }) {
  const { can, locale } = useWorkspace();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<Pending | null>(null);
  const [editing, setEditing] = useState(false);
  // কাজের পরে backend যে নতুন অবস্থা ফেরত দেয়; parent এর কপি পুরনো হলে এটাই দেখানো হয়
  const [latest, setLatest] = useState<Space | null>(null);
  const s = space && latest?.id === space.id && latest.version > space.version ? latest : space;

  const mutation = useMutation({
    mutationFn: async (p: Pending & { note?: string }) => {
      if (!space) return;
      if (p.kind === "status") return changeSpaceStatus(space.id, p.action, p.note);
      if (p.kind === "archive") return archiveSpace(space.id);
      if (p.kind === "restore") return restoreSpace(space.id);
      return deleteSpace(space.id);
    },
    onSuccess: async (data, p) => {
      if (data) setLatest(data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.properties.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      const done = { status: "অবস্থা বদলানো হয়েছে", archive: "ইউনিট আর্কাইভ হয়েছে", restore: "ইউনিট ফিরিয়ে আনা হয়েছে", delete: "ইউনিট মুছে ফেলা হয়েছে" };
      toast.success(done[p.kind]);
      setPending(null);
      // status বদলে sheet খোলা থাকে (নতুন অবস্থা তালিকা থেকে আসে); বাকিগুলোতে বন্ধ
      if (p.kind !== "status") onOpenChange(false);
    },
    onError: (error) => {
      toast.error("কাজটি করা যায়নি", { description: errorMessage(error) });
      setPending(null);
    },
  });

  const editable = s && !s.isArchived && !s.property.isArchived;
  const actions = s && editable && can("space.edit") ? (Object.keys(SPACE_ACTIONS) as SpaceAction[]).filter((a) => SPACE_ACTIONS[a].from.includes(s.status)) : [];
  const attributes = s ? Object.entries(s.attributes ?? {}).filter(([key, v]) => key !== "shopName" && key !== "spaceName" && v !== null && v !== "") : [];

  return (
    <>
      <Sheet open={Boolean(space)} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {s && (
            <>
              <SheetHeader className="border-b border-border">
                <div className="flex flex-wrap items-center gap-2 pr-8">
                  <SheetTitle className="text-xl">{s.code}</SheetTitle>
                  <StatusPill kind="space" status={s.status} />
                  {s.isArchived && <span className="rounded-full bg-status-neutral-bg px-2 py-0.5 text-xs text-status-neutral-fg">আর্কাইভ</span>}
                </div>
                <SheetDescription>
                  {spaceLabel(s)} ·{" "}
                  <Link href={`/properties/${s.propertyId}`} className="underline-offset-2 hover:underline">
                    {s.property.name}
                  </Link>
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-6 px-4 pb-6">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <Item label="মাসিক ভাড়া">
                    <Money value={s.defaultRent} locale={locale} className="font-semibold" />
                  </Item>
                  <Item label="সার্ভিস চার্জ">
                    <Money value={s.defaultServiceCharge} locale={locale} />
                  </Item>
                  <Item label="বিল্ডিং">{s.building?.name ?? "—"}</Item>
                  <Item label="তলা">{floorName(s.floor) ?? "—"}</Item>
                  <Item label="আয়তন">{s.areaSqft ? `${formatNumber(Number(s.areaSqft), locale)} বর্গফুট` : "—"}</Item>
                  {s.type === "SHOP" && typeof s.attributes.shopName === "string" && <Item label="দোকানের নাম">{s.attributes.shopName}</Item>}
                  {s.type === "OTHER" && typeof s.attributes.spaceName === "string" && <Item label="জায়গার নাম">{s.attributes.spaceName}</Item>}
                  <Item label="শেষ বদল">{formatDateTime(s.updatedAt, locale)}</Item>
                  {attributes.map(([k, v]) => (
                    <Item key={k} label={k}>
                      {typeof v === "boolean" ? (v ? "হ্যাঁ" : "না") : String(v)}
                    </Item>
                  ))}
                </dl>

                {s.status === "OCCUPIED" && (
                  <p className="rounded-lg bg-status-success-bg p-3 text-sm text-status-success-fg">
                    এই ইউনিটে চলমান চুক্তি আছে। খালি করতে চুক্তিটি শেষ করুন; অবস্থা নিজে থেকে বদলাবে।
                  </p>
                )}
                {s.property.isArchived && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">সম্পত্তিটি আর্কাইভ করা, তাই ইউনিট বদলানো যাবে না।</p>}

                {actions.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-medium text-muted-foreground">অবস্থা বদলান</h3>
                    <div className="flex flex-wrap gap-2">
                      {actions.map((a) => (
                        <Button key={a} variant="outline" onClick={() => setPending({ kind: "status", action: a })}>
                          {SPACE_ACTIONS[a].label}
                        </Button>
                      ))}
                    </div>
                  </section>
                )}

                <section className="flex flex-wrap gap-2 border-t border-border pt-4">
                  {editable && can("space.edit") && (
                    <Button onClick={() => setEditing(true)}>
                      <Pencil aria-hidden="true" /> সম্পাদনা
                    </Button>
                  )}
                  {!s.isArchived && can("space.archive") && (s.status === "VACANT" || s.status === "MAINTENANCE") && (
                    <Button variant="outline" onClick={() => setPending({ kind: "archive" })}>
                      <Archive aria-hidden="true" /> আর্কাইভ
                    </Button>
                  )}
                  {s.isArchived && can("space.restore") && (
                    <Button variant="outline" onClick={() => setPending({ kind: "restore" })}>
                      <ArchiveRestore aria-hidden="true" /> ফিরিয়ে আনুন
                    </Button>
                  )}
                  {can("space.delete") && (s.status === "VACANT" || s.status === "MAINTENANCE") && (
                    <Button variant="destructive" onClick={() => setPending({ kind: "delete" })}>
                      <Trash2 aria-hidden="true" /> মুছুন
                    </Button>
                  )}
                </section>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {s && <SpaceFormDialog open={editing} onOpenChange={setEditing} space={s} onSaved={setLatest} />}

      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => !open && !mutation.isPending && setPending(null)}
        pending={mutation.isPending}
        destructive={pending?.kind === "delete"}
        {...confirmText(pending, s)}
        onConfirm={() => {
          if (pending) mutation.mutate(pending);
        }}
      />
    </>
  );
}

function confirmText(p: Pending | null, s: Space | null) {
  const code = s?.code ?? "";
  if (!p) return { title: "" };
  if (p.kind === "status") {
    return { title: `${code}: ${SPACE_ACTIONS[p.action].label}?`, description: SPACE_ACTIONS[p.action].confirm, confirmLabel: SPACE_ACTIONS[p.action].label };
  }
  if (p.kind === "archive") {
    return { title: `${code} আর্কাইভ করবেন?`, description: "তালিকা ও হিসাব থেকে সরে যাবে, ইতিহাস থাকবে। পরে ফিরিয়ে আনা যাবে।", confirmLabel: "আর্কাইভ করুন" };
  }
  if (p.kind === "restore") {
    return { title: `${code} ফিরিয়ে আনবেন?`, description: `ইউনিটটি আবার ${statusLabel("space", s?.status ?? "VACANT")} হিসেবে তালিকায় আসবে।`, confirmLabel: "ফিরিয়ে আনুন" };
  }
  return {
    title: `${code} মুছে ফেলবেন?`,
    description: "শুধু কোনো চুক্তি বা ইতিহাস ছাড়া ইউনিট মোছা যায়। ইতিহাস থাকলে আর্কাইভ করুন।",
    confirmLabel: "মুছে ফেলুন",
  };
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate">{children}</dd>
    </div>
  );
}
