import type { ListParams } from "@/lib/api/types";

// সব query key এক জায়গায়: mutation এর পরে invalidate করতে module এর root key ব্যবহার করুন
// (যেমন queryClient.invalidateQueries({ queryKey: queryKeys.invoices.all }))।
export const queryKeys = {
  auth: {
    profile: () => ["auth", "profile"] as const,
  },
  dashboard: {
    all: ["dashboard"] as const,
    properties: () => ["dashboard", "properties"] as const,
    spaces: () => ["dashboard", "spaces"] as const,
    agreements: () => ["dashboard", "agreements"] as const,
    unpaid: () => ["dashboard", "unpaid"] as const,
  },
  properties: {
    all: ["properties"] as const,
    list: (params: ListParams) => ["properties", "list", params] as const,
    detail: (id: string) => ["properties", "detail", id] as const,
  },
  spaces: {
    all: ["spaces"] as const,
    list: (params: ListParams) => ["spaces", "list", params] as const,
  },
  invoices: {
    all: ["invoices"] as const,
    list: (params: ListParams) => ["invoices", "list", params] as const,
    detail: (id: string) => ["invoices", "detail", id] as const,
  },
} as const;
