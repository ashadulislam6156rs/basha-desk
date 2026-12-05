"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DoorOpen, Plus } from "lucide-react";
import { useState } from "react";
import { DataTable, type Column } from "@/components/common/data-table";
import { NativeSelect } from "@/components/common/form-field";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { SearchInput } from "@/components/common/search-input";
import { EmptyState } from "@/components/common/states";
import { StatusPill } from "@/components/common/status-pill";
import { Button } from "@/components/ui/button";
import { listProperties } from "@/features/properties/api/properties.api";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { useListParams } from "@/hooks/use-list-params";
import { useT } from "@/lib/ui-language";
import { queryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";
import { SPACE_TYPES, SPACE_TYPE_LABEL, floorName, listSpaces, spaceLabel, type Space } from "../api/spaces.api";
import { SpaceFormDialog } from "./space-form-dialog";
import { SpaceSheet } from "./space-sheet";

const STATUS_FILTERS = [
  { value: undefined, label: ["সব", "All"] },
  { value: "VACANT", label: ["খালি", "Vacant"] },
  { value: "OCCUPIED", label: ["ভাড়া দেওয়া", "Occupied"] },
  { value: "RESERVED", label: ["রিজার্ভড", "Reserved"] },
  { value: "MAINTENANCE", label: ["মেইনটেন্যান্স", "Maintenance"] },
] as const;

const PROPERTY_OPTIONS = { pageSize: 100, sort: "name", order: "asc" } as const;

/** সব ইউনিটের তালিকা (AppFlow §4.3): অবস্থা/ধরন/সম্পত্তি ফিল্টার, সারিতে ক্লিক করলে বিস্তারিত */
export function SpaceList() {
  const { can, locale } = useWorkspace();
  const { t } = useT();
  const [selected, setSelected] = useState<Space | null>(null);
  const [creating, setCreating] = useState(false);
  const list = useListParams({ sort: "code", order: "asc" }, ["status", "type", "propertyId", "archived"]);
  const query = useQuery({
    queryKey: queryKeys.spaces.list(list.params),
    queryFn: () => listSpaces(list.params),
    placeholderData: keepPreviousData,
  });
  const properties = useQuery({ queryKey: queryKeys.properties.list(PROPERTY_OPTIONS), queryFn: () => listProperties(PROPERTY_OPTIONS) });
  const multiProperty = (properties.data?.meta.total ?? 0) > 1;

  const columns: Column<Space>[] = [
    { key: "code", header: t("কোড", "Code"), sortKey: "code", cell: (s) => <span className="font-medium">{s.code}</span>, hideOnMobile: true },
    { key: "type", header: t("ধরন", "Type"), sortKey: "type", cell: (s) => spaceLabel(s) },
    ...(multiProperty ? [{ key: "property", header: t("সম্পত্তি", "Property"), cell: (s: Space) => <span className="truncate">{s.property.name}</span>, hideOnMobile: true }] : []),
    {
      key: "place",
      header: t("অবস্থান", "Location"),
      cell: (s) => [s.building?.name, floorName(s.floor)].filter(Boolean).join(" · ") || "—",
    },
    { key: "status", header: t("অবস্থা", "Status"), sortKey: "status", cell: (s) => <StatusPill kind="space" status={s.status} /> },
    { key: "rent", header: t("ভাড়া", "Rent"), align: "right", sortKey: "defaultRent", cell: (s) => <Money value={s.defaultRent} locale={locale} /> },
  ];

  const filtered = Boolean(list.params.search || list.params.status || list.params.type || list.params.propertyId || list.params.archived);

  return (
    <>
      <PageHeader
        title={t("জায়গা (Spaces)", "Spaces")}
        description={t("ফ্ল্যাট, দোকান, পার্কিং: সব জায়গার অবস্থা এক তালিকায়", "Flats, shops, parking: the status of all spaces in one list")}
        actions={
          can("space.create") && (
            <Button onClick={() => setCreating(true)} disabled={properties.data?.meta.total === 0}>
              <Plus aria-hidden="true" /> {t("নতুন জায়গা", "New space")}
            </Button>
          )
        }
      />

      <div className="mb-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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
          <SearchInput value={list.params.search} onChange={(search) => list.update({ search })} placeholder={t("কোড দিয়ে খুঁজুন…", "Search by code…")} />
        </div>
        <div className="flex flex-wrap gap-2">
          {multiProperty && (
            <NativeSelect
              aria-label={t("সম্পত্তি", "Property")}
              className="w-auto min-w-40"
              value={(list.params.propertyId as string) ?? ""}
              onChange={(e) => list.update({ propertyId: e.target.value })}
            >
              <option value="">{t("সব সম্পত্তি", "All properties")}</option>
              {properties.data?.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          )}
          <NativeSelect aria-label={t("ধরন", "Type")} className="w-auto" value={(list.params.type as string) ?? ""} onChange={(e) => list.update({ type: e.target.value })}>
            <option value="">{t("সব ধরন", "All types")}</option>
            {SPACE_TYPES.map((t) => (
              <option key={t} value={t}>
                {SPACE_TYPE_LABEL[t]}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect aria-label={t("আর্কাইভ", "Archive")} className="w-auto" value={(list.params.archived as string) ?? ""} onChange={(e) => list.update({ archived: e.target.value })}>
            <option value="">{t("চালু জায়গা", "Active spaces")}</option>
            <option value="archived">{t("আর্কাইভ করা", "Archived")}</option>
            <option value="all">{t("সব", "All")}</option>
          </NativeSelect>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={query.data?.data}
        rowKey={(s) => s.id}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        meta={query.data?.meta}
        onPageChange={list.setPage}
        sort={list.params.sort}
        order={list.params.order}
        onSort={list.toggleSort}
        onRowClick={setSelected}
        mobileTitle={(s) => (
          <span className="flex items-center justify-between gap-2">
            <span className="truncate">{s.code}</span>
            {multiProperty && <span className="truncate text-xs font-normal text-muted-foreground">{s.property.name}</span>}
          </span>
        )}
        empty={
          filtered ? (
            <EmptyState title={t("এই ফিল্টারে কোনো জায়গা নেই", "No spaces match this filter")} description={t("ফিল্টার বা খোঁজার লেখা বদলে দেখুন।", "Try changing the filter or search text.")} />
          ) : (
            <EmptyState
              icon={DoorOpen}
              title={t("এখনো কোনো জায়গা নেই", "No spaces yet")}
              description={properties.data?.meta.total === 0 ? t("আগে একটা সম্পত্তি যোগ করুন, তারপর তার জায়গা যোগ করুন।", "Add a property first, then add its spaces.") : t("প্রথম জায়গা যোগ করুন।", "Add your first space.")}
            />
          )
        }
      />

      <SpaceSheet space={selected} onOpenChange={(open) => !open && setSelected(null)} />
      <SpaceFormDialog
        open={creating}
        onOpenChange={setCreating}
        propertyId={(list.params.propertyId as string) || (properties.data?.meta.total === 1 ? properties.data.data[0].id : undefined)}
      />
    </>
  );
}
