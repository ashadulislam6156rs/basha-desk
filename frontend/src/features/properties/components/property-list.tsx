"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Archive, Building2, MapPin, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pagination } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { SearchInput } from "@/components/common/search-input";
import { EmptyState, ErrorState } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { useListParams } from "@/hooks/use-list-params";
import { useT } from "@/lib/ui-language";
import { queryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";
import { listProperties, type PropertyListItem } from "../api/properties.api";
import { OccupancyBar } from "./occupancy-bar";
import { PropertyFormDialog } from "./property-form-dialog";

const STATUS_FILTERS = [
  { value: undefined, label: ["চালু", "Active"] },
  { value: "archived", label: ["আর্কাইভ", "Archived"] },
  { value: "all", label: ["সব", "All"] },
] as const;

/** সম্পত্তির তালিকা (AppFlow §4.2): কার্ড গ্রিড, প্রতিটায় ইউনিটের অবস্থা */
export function PropertyList() {
  const router = useRouter();
  const { t } = useT();
  const { can } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const list = useListParams({ sort: "name", order: "asc", pageSize: 12 }, [
    "status",
  ]);
  const query = useQuery({
    queryKey: queryKeys.properties.list(list.params),
    queryFn: () => listProperties(list.params),
    placeholderData: keepPreviousData,
  });

  const filtered = Boolean(list.params.search || list.params.status);
  const addButton = can("property.create") && (
    <Button onClick={() => setCreating(true)}>
      <Plus aria-hidden="true" /> {t("নতুন সম্পত্তি", "New property")}
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t("সম্পত্তি", "Properties")}
        description={t("আপনার বাড়ি, মার্কেট ও কমপ্লেক্স", "Your houses, markets and complexes")}
        actions={addButton}
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label={t("অবস্থা অনুযায়ী ফিল্টার", "Filter by status")}
        >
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
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted",
                )}
              >
                {t(f.label[0], f.label[1])}
              </button>
            );
          })}
        </div>
        <SearchInput
          value={list.params.search}
          onChange={(search) => list.update({ search })}
          placeholder={t("নাম, কোড বা ঠিকানা…", "Name, code or address…")}
        />
      </div>

      {query.error && !query.data ? (
        <div className="rounded-xl border border-border bg-card">
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        </div>
      ) : query.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : query.data?.data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card">
          {filtered ? (
            <EmptyState
              title={t("এই ফিল্টারে কোনো সম্পত্তি নেই", "No properties match this filter")}
              description={t("খোঁজার লেখা বা ফিল্টার বদলে দেখুন।", "Try changing your search or filter.")}
            />
          ) : (
            <EmptyState
              icon={Building2}
              title={t("এখনো কোনো সম্পত্তি নেই", "No properties yet")}
              description={t("প্রথম সম্পত্তি যোগ করুন, তারপর এর ভেতরে বিল্ডিং, তলা ও ইউনিট সাজান।", "Add your first property, then set up its buildings, floors and units.")}
              action={addButton}
            />
          )}
        </div>
      ) : (
        <>
          <ul
            className={cn(
              "grid gap-4 sm:grid-cols-2 xl:grid-cols-3",
              query.isPlaceholderData && "opacity-60",
            )}
          >
            {query.data?.data.map((p) => (
              <li key={p.id}>
                <PropertyCard property={p} />
              </li>
            ))}
          </ul>
          {query.data && query.data.meta.totalPages > 1 && (
            <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
              <Pagination meta={query.data.meta} onPageChange={list.setPage} />
            </div>
          )}
        </>
      )}

      <PropertyFormDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(id) => router.push(`/properties/${id}`)}
      />
    </>
  );
}

function PropertyCard({ property: p }: { property: PropertyListItem }) {
  const { t } = useT();
  const place = [p.upazila, p.district].filter(Boolean).join(", ");
  return (
    <article className="group relative flex h-full flex-col gap-4 rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md focus-within:ring-3 focus-within:ring-ring/50">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Building2 aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">
            {/* পুরো কার্ড ক্লিকযোগ্য: লিংকের ::after কার্ড ঢেকে দেয় */}
            <Link
              href={`/properties/${p.id}`}
              className="outline-none after:absolute after:inset-0"
            >
              {p.name}
            </Link>
          </h2>
          <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted-foreground">
            <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{place || p.address}</span>
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {p.code && (
            <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
              {p.code}
            </span>
          )}
          {p.isArchived && (
            <span className="inline-flex items-center gap-1 rounded-full bg-status-neutral-bg px-2 py-0.5 text-xs text-status-neutral-fg">
              <Archive aria-hidden="true" className="size-3" /> {t("আর্কাইভ", "Archived")}
            </span>
          )}
        </div>
      </div>
      <OccupancyBar counts={p.spaceCounts} className="mt-auto" />
    </article>
  );
}
