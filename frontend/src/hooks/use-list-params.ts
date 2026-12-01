"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import type { ListParams } from "@/lib/api/types";

/**
 * তালিকার অবস্থা (page, search, sort, filter) URL এ: রিফ্রেশ/শেয়ার/back বাটনে থাকে।
 * ব্যবহার করা পেজকে <Suspense> এ মোড়াতে হবে (useSearchParams)।
 *
 *   const list = useListParams({ sort: "name", order: "asc" }, ["status", "propertyId"]);
 *   useQuery({ queryKey: [..., list.params], queryFn: () => api(list.params) })
 */
export function useListParams(
  defaults: { sort?: string; order?: "asc" | "desc"; pageSize?: number } = {},
  filterKeys: readonly string[] = [],
) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const params = useMemo<ListParams>(() => {
    const p: ListParams = {
      page: Number(searchParams.get("page")) || 1,
      pageSize: Number(searchParams.get("pageSize")) || defaults.pageSize || 20,
      search: searchParams.get("search") || undefined,
      sort: searchParams.get("sort") || defaults.sort,
      order:
        (searchParams.get("order") as "asc" | "desc" | null) || defaults.order,
    };
    for (const key of filterKeys) p[key] = searchParams.get(key) || undefined;
    return p;
    // filterKeys/defaults কল-সাইটে স্থির
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  /** কয়েকটা মান একসাথে বদলায়; page ছাড়া কিছু বদলালে page ১ এ ফেরে। */
  const update = useCallback(
    (changes: Record<string, string | number | undefined | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(changes)) {
        if (v === undefined || v === null || v === "") next.delete(k);
        else next.set(k, String(v));
      }
      if (!("page" in changes)) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  const toggleSort = useCallback(
    (key: string) => {
      const same = params.sort === key;
      update({
        sort: key,
        order: same && params.order === "asc" ? "desc" : "asc",
      });
    },
    [params.sort, params.order, update],
  );

  return {
    params,
    update,
    toggleSort,
    setPage: (page: number) => update({ page }),
  };
}

/** axios এ পাঠানোর জন্য খালি মান বাদ দেয়। */
export function cleanParams(params: ListParams) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== ""),
  );
}
