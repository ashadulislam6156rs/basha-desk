"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  Building,
  Layers,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  floorName,
  listSpaces,
  type Space,
  type SpaceStatus,
} from "@/features/spaces/api/spaces.api";
import { SpaceFormDialog } from "@/features/spaces/components/space-form-dialog";
import { SpaceSheet } from "@/features/spaces/components/space-sheet";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { errorMessage } from "@/lib/api/error-messages";
import { formatMoney, formatNumber } from "@/lib/format";
import { queryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";
import {
  archiveProperty,
  deleteBuilding,
  deleteFloor,
  deleteProperty,
  getProperty,
  restoreProperty,
  type Building as BuildingT,
  type Floor,
  type PropertyDetail as PropertyDetailT,
} from "../api/properties.api";
import { OccupancyBar } from "./occupancy-bar";
import { PropertyFormDialog } from "./property-form-dialog";
import { InventorySetupDialog } from "./inventory-setup-dialog";
import { BuildingDialog, FloorDialog } from "./structure-dialogs";

const SPACE_PAGE = 100;

const TILE: Record<SpaceStatus, string> = {
  VACANT: "border-status-info-fg/30 bg-status-info-bg text-status-info-fg",
  OCCUPIED:
    "border-status-success-fg/30 bg-status-success-bg text-status-success-fg",
  RESERVED:
    "border-status-warning-fg/30 bg-status-warning-bg text-status-warning-fg",
  MAINTENANCE:
    "border-status-neutral-fg/30 bg-status-neutral-bg text-status-neutral-fg",
};

type Confirm =
  | { kind: "archive" | "restore" | "delete" }
  | { kind: "delete-building"; building: BuildingT }
  | { kind: "delete-floor"; floor: Floor; building: BuildingT };

type Dialog =
  | { kind: "edit-property" }
  | { kind: "inventory-setup" }
  | { kind: "building"; building?: BuildingT }
  | { kind: "floor"; building: BuildingT; floor?: Floor }
  | { kind: "space"; buildingId?: string; floorId?: string };

/** সম্পত্তির বিস্তারিত (AppFlow §4.2): বিল্ডিং → তলা → ইউনিটের গ্রিড, প্রতিটি ইউনিট অবস্থার রঙে */
export function PropertyDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { can } = useWorkspace();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [selected, setSelected] = useState<Space | null>(null);

  const property = useQuery({
    queryKey: queryKeys.properties.detail(id),
    queryFn: () => getProperty(id),
  });
  const spaceParams = {
    propertyId: id,
    pageSize: SPACE_PAGE,
    sort: "code",
    order: "asc" as const,
  };
  const spaces = useQuery({
    queryKey: queryKeys.spaces.list(spaceParams),
    queryFn: () => listSpaces(spaceParams),
  });

  const mutation = useMutation({
    mutationFn: async (c: Confirm) => {
      if (c.kind === "archive") return archiveProperty(id);
      if (c.kind === "restore") return restoreProperty(id);
      if (c.kind === "delete") return deleteProperty(id);
      if (c.kind === "delete-building") return deleteBuilding(c.building.id);
      if (c.kind === "delete-floor") return deleteFloor(c.floor.id);
    },
    onSuccess: async (_d, c) => {
      const msg = {
        archive: "সম্পত্তি আর্কাইভ হয়েছে",
        restore: "সম্পত্তি ফিরিয়ে আনা হয়েছে",
        delete: "সম্পত্তি মুছে ফেলা হয়েছে",
        "delete-building": "বিল্ডিং মুছে ফেলা হয়েছে",
        "delete-floor": "তলা মুছে ফেলা হয়েছে",
      };
      toast.success(msg[c.kind]);
      setConfirm(null);
      if (c.kind === "delete") {
        router.replace("/properties");
        queryClient.removeQueries({
          queryKey: queryKeys.properties.detail(id),
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.properties.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
    },
    onError: (error) => {
      toast.error("কাজটি করা যায়নি", { description: errorMessage(error) });
      setConfirm(null);
    },
  });

  if (property.error && !property.data) {
    return (
      <>
        <PageHeader
          title="সম্পত্তি"
          breadcrumb={[
            { label: "সম্পত্তি", href: "/properties" },
            { label: "পাওয়া যায়নি" },
          ]}
        />
        <div className="rounded-xl border border-border bg-card">
          <ErrorState
            error={property.error}
            onRetry={() => property.refetch()}
          />
        </div>
      </>
    );
  }
  if (!property.data) return <DetailSkeleton />;

  const p = property.data;
  const editable = !p.isArchived;
  const canEdit = editable && can("property.edit");
  const canAddSpace = editable && can("space.create");
  const list = spaces.data?.data ?? [];
  const truncated = (spaces.data?.meta.total ?? 0) > list.length;

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "সম্পত্তি", href: "/properties" },
          { label: p.name },
        ]}
        title={
          <span className="inline-flex items-center gap-2">
            {p.name}
            {p.code && (
              <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-sm font-normal">
                {p.code}
              </span>
            )}
          </span>
        }
        description={
          <span className="inline-flex items-center gap-1">
            <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
            {[p.address, p.upazila, p.district].filter(Boolean).join(", ")}
          </span>
        }
        actions={
          <>
            {canAddSpace && (
              <><Button variant="outline" onClick={() => setDialog({ kind: "inventory-setup" })}><Layers aria-hidden="true" /> একসাথে জায়গা setup</Button><Button onClick={() => setDialog({ kind: "space" })}><Plus aria-hidden="true" /> নতুন জায়গা</Button></>
            )}
            {canEdit && (
              <Button
                variant="outline"
                onClick={() => setDialog({ kind: "edit-property" })}
              >
                <Pencil aria-hidden="true" /> সম্পাদনা
              </Button>
            )}
            <PropertyMenu property={p} onPick={setConfirm} />
          </>
        }
      />

      {p.isArchived && (
        <p className="mb-4 rounded-lg border border-border bg-muted p-3 text-sm text-muted-foreground">
          সম্পত্তিটি আর্কাইভ করা। ফিরিয়ে না আনা পর্যন্ত এর বিল্ডিং বা জায়গা
          বদলানো যাবে না।
        </p>
      )}

      <section className="mb-6 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="flex flex-col justify-center rounded-xl border border-border bg-card p-5">
          <OccupancyBar counts={p.spaceCounts} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="বিল্ডিং" value={formatNumber(p.buildings.length)} />
          <Stat
            label="তলা"
            value={formatNumber(
              p.buildings.reduce((n, b) => n + b.floorsByBuilding.length, 0),
            )}
          />
          <Stat label="খালি জায়গা" value={formatNumber(p.spaceCounts.VACANT)} />
          <Stat label="মোট জায়গা" value={formatNumber(p.spaceCounts.total)} />
        </div>
      </section>

      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">বিল্ডিং ও ভাড়ার জায়গা</h2>
        {canEdit && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDialog({ kind: "building" })}
          >
            <Plus aria-hidden="true" /> বিল্ডিং
          </Button>
        )}
      </div>

      {spaces.error && !spaces.data ? (
        <div className="rounded-xl border border-border bg-card">
          <ErrorState error={spaces.error} onRetry={() => spaces.refetch()} />
        </div>
      ) : !spaces.data ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : p.buildings.length === 0 && list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card">
          <EmptyState
            icon={Building}
            title="কাঠামো এখনো সাজানো হয়নি"
            description="আগে building ও floor যোগ করুন; তারপর বাড়ি, shop, parking slot বা অন্য জায়গা যোগ করুন।"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {canEdit && (
                  <Button
                    variant="outline"
                    onClick={() => setDialog({ kind: "building" })}
                  >
                    <Plus aria-hidden="true" /> বিল্ডিং
                  </Button>
                )}
                {canAddSpace && (
                  <Button onClick={() => setDialog({ kind: "space" })}>
                    <Plus aria-hidden="true" /> জায়গা
                  </Button>
                )}
              </div>
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {p.buildings.map((b) => (
            <BuildingCard
              key={b.id}
              building={b}
              spaces={list.filter((s) => s.buildingId === b.id)}
              canEdit={canEdit}
              canAddSpace={canAddSpace}
              onSpace={setSelected}
              onDialog={setDialog}
              onConfirm={setConfirm}
            />
          ))}
          {list.some((s) => !s.buildingId) && (
            <section className="rounded-xl border border-border bg-card p-4">
              <h3 className="mb-3 text-sm font-medium text-muted-foreground">
                {p.buildings.length ? "বিল্ডিং ছাড়া জায়গা" : "জায়গা"}
              </h3>
              <SpaceGrid
                spaces={list.filter((s) => !s.buildingId)}
                onSpace={setSelected}
              />
            </section>
          )}
          {truncated && (
            <p className="text-sm text-muted-foreground">
              প্রথম {formatNumber(SPACE_PAGE)}টি জায়গা দেখানো হচ্ছে।{" "}
              <Link
                href={`/spaces?propertyId=${p.id}`}
                className="font-medium text-primary hover:underline"
              >
                সব জায়গার তালিকা দেখুন
              </Link>
            </p>
          )}
        </div>
      )}

      <PropertyFormDialog
        open={dialog?.kind === "edit-property"}
        onOpenChange={(o) => !o && setDialog(null)}
        property={p}
      />
      <BuildingDialog
        open={dialog?.kind === "building"}
        onOpenChange={(o) => !o && setDialog(null)}
        propertyId={p.id}
        building={dialog?.kind === "building" ? dialog.building : undefined}
      />
      {dialog?.kind === "floor" && (
        <FloorDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          propertyId={p.id}
          building={dialog.building}
          floor={dialog.floor}
        />
      )}
      <SpaceFormDialog
        open={dialog?.kind === "space"}
        onOpenChange={(o) => !o && setDialog(null)}
        propertyId={p.id}
        preset={
          dialog?.kind === "space"
            ? { buildingId: dialog.buildingId, floorId: dialog.floorId }
            : undefined
        }
      />
      <InventorySetupDialog open={dialog?.kind === "inventory-setup"} onOpenChange={(open) => !open && setDialog(null)} propertyId={p.id} buildings={p.buildings} />
      <SpaceSheet
        space={selected}
        onOpenChange={(o) => !o && setSelected(null)}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(o) => !o && !mutation.isPending && setConfirm(null)}
        pending={mutation.isPending}
        destructive={confirm?.kind.startsWith("delete")}
        {...confirmText(confirm, p)}
        onConfirm={() => {
          if (confirm) mutation.mutate(confirm);
        }}
      />
    </>
  );
}

function PropertyMenu({
  property: p,
  onPick,
}: {
  property: PropertyDetailT;
  onPick: (c: Confirm) => void;
}) {
  const { can } = useWorkspace();
  const items = [
    !p.isArchived &&
      can("property.archive") && {
        key: "archive",
        icon: Archive,
        label: "আর্কাইভ করুন",
      },
    p.isArchived &&
      can("property.restore") && {
        key: "restore",
        icon: ArchiveRestore,
        label: "ফিরিয়ে আনুন",
      },
    can("property.delete") && {
      key: "delete",
      icon: Trash2,
      label: "মুছে ফেলুন",
      destructive: true,
    },
  ].filter(Boolean) as {
    key: "archive" | "restore" | "delete";
    icon: typeof Archive;
    label: string;
    destructive?: boolean;
  }[];
  if (items.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="icon" aria-label="আরও কাজ" />}
      >
        <MoreHorizontal aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.map(({ key, icon: Icon, label, destructive }) => (
          <DropdownMenuItem
            key={key}
            variant={destructive ? "destructive" : "default"}
            onClick={() => onPick({ kind: key })}
          >
            <Icon aria-hidden="true" /> {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BuildingCard({
  building: b,
  spaces,
  canEdit,
  canAddSpace,
  onSpace,
  onDialog,
  onConfirm,
}: {
  building: BuildingT;
  spaces: Space[];
  canEdit: boolean;
  canAddSpace: boolean;
  onSpace: (s: Space) => void;
  onDialog: (d: Dialog) => void;
  onConfirm: (c: Confirm) => void;
}) {
  // উপরের তলা উপরে, যেমন বাড়ি দেখতে
  const floors = [...b.floorsByBuilding].sort((x, y) => y.level - x.level);
  const noFloor = spaces.filter((s) => !s.floorId);

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3">
        <div className="flex items-center gap-2">
          <Building aria-hidden="true" className="size-4 text-primary" />
          <h3 className="font-semibold">{b.name}</h3>
          <span className="text-sm text-muted-foreground">
            · {formatNumber(b.floorsByBuilding.length)} তলা ·{" "}
            {formatNumber(spaces.length)}টি জায়গা
          </span>
        </div>
        {canEdit && (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDialog({ kind: "floor", building: b })}
            >
              <Plus aria-hidden="true" /> তলা
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${b.name} সম্পাদনা`}
              onClick={() => onDialog({ kind: "building", building: b })}
            >
              <Pencil aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${b.name} মুছুন`}
              onClick={() =>
                onConfirm({ kind: "delete-building", building: b })
              }
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        )}
      </header>

      {floors.length === 0 && noFloor.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">
          এখনো কোনো তলা বা ভাড়ার জায়গা নেই।
        </p>
      ) : (
        <ol className="divide-y divide-border">
          {floors.map((f) => {
            const here = spaces.filter((s) => s.floorId === f.id);
            return (
              <li
                key={f.id}
                className="grid gap-3 px-4 py-3 sm:grid-cols-[9rem_1fr]"
              >
                <div className="flex items-start justify-between gap-2 sm:flex-col sm:justify-start">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                    <Layers
                      aria-hidden="true"
                      className="size-3.5 text-muted-foreground"
                    />
                    {floorName(f)}
                  </span>
                  {canEdit && (
                    <span className="flex gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`${floorName(f)} সম্পাদনা`}
                        onClick={() =>
                          onDialog({ kind: "floor", building: b, floor: f })
                        }
                      >
                        <Pencil aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`${floorName(f)} মুছুন`}
                        onClick={() =>
                          onConfirm({
                            kind: "delete-floor",
                            floor: f,
                            building: b,
                          })
                        }
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </span>
                  )}
                </div>
                <SpaceGrid
                  spaces={here}
                  onSpace={onSpace}
                  onAdd={
                    canAddSpace
                      ? () =>
                          onDialog({
                            kind: "space",
                            buildingId: b.id,
                            floorId: f.id,
                          })
                      : undefined
                  }
                />
              </li>
            );
          })}
          {noFloor.length > 0 && (
            <li className="grid gap-3 px-4 py-3 sm:grid-cols-[9rem_1fr]">
              <span className="text-sm text-muted-foreground">তলা ছাড়া</span>
              <SpaceGrid spaces={noFloor} onSpace={onSpace} />
            </li>
          )}
        </ol>
      )}
    </section>
  );
}

function SpaceGrid({
  spaces,
  onSpace,
  onAdd,
}: {
  spaces: Space[];
  onSpace: (s: Space) => void;
  onAdd?: () => void;
}) {
  const { locale } = useWorkspace();
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
      {spaces.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            onClick={() => onSpace(s)}
            className={cn(
              "flex w-full flex-col items-start rounded-lg border px-3 py-2 text-left transition-transform hover:-translate-y-0.5 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              TILE[s.status],
              s.isArchived && "opacity-50",
            )}
          >
            <span className="w-full truncate font-semibold">{s.code}</span>
            <span className="text-xs tabular-nums opacity-80">
              {formatMoney(s.defaultRent, locale)}
            </span>
          </button>
        </li>
      ))}
      {onAdd && (
        <li>
          <button
            type="button"
            onClick={onAdd}
            className="flex h-full min-h-14 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border text-sm text-muted-foreground hover:border-primary hover:text-primary"
          >
            <Plus aria-hidden="true" className="size-4" /> জায়গা
          </button>
        </li>
      )}
    </ul>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function confirmText(c: Confirm | null, p: PropertyDetailT) {
  if (!c) return { title: "" };
  switch (c.kind) {
    case "archive":
      return {
        title: `${p.name} আর্কাইভ করবেন?`,
        description:
          "চলমান চুক্তি থাকলে আর্কাইভ করা যাবে না। আর্কাইভ করলে ইউনিটগুলো তালিকা থেকে সরে যাবে, ইতিহাস থাকবে।",
        confirmLabel: "আর্কাইভ করুন",
      };
    case "restore":
      return {
        title: `${p.name} ফিরিয়ে আনবেন?`,
        description: "সম্পত্তি ও এর ইউনিটগুলো আবার চালু তালিকায় আসবে।",
        confirmLabel: "ফিরিয়ে আনুন",
      };
    case "delete":
      return {
        title: `${p.name} মুছে ফেলবেন?`,
        description:
          "শুধু খালি সম্পত্তি (কোনো বিল্ডিং বা ইউনিট নেই) মোছা যায়। ডেটা থাকলে আর্কাইভ করুন।",
        confirmLabel: "মুছে ফেলুন",
      };
    case "delete-building":
      return {
        title: `${c.building.name} মুছে ফেলবেন?`,
        description:
          "এর তলাগুলোও মুছে যাবে। বিল্ডিংয়ে ইউনিট থাকলে আগে সেগুলো সরাতে হবে।",
        confirmLabel: "মুছে ফেলুন",
      };
    case "delete-floor":
      return {
        title: `${c.building.name}: ${floorName(c.floor)} মুছে ফেলবেন?`,
        description: "তলায় ইউনিট থাকলে আগে সেগুলো অন্য তলায় নিতে হবে।",
        confirmLabel: "মুছে ফেলুন",
      };
  }
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
