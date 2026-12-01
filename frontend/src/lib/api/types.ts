/** Backend এর shared list contract (common/list-query.ts) */
export type PageMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

export type Paginated<T> = { data: T[]; meta: PageMeta };

export type DataEnvelope<T> = { data: T };

/** তালিকার query: page/pageSize/search/sort/order + module এর নিজস্ব filter */
export type ListParams = {
  page?: number;
  pageSize?: number;
  search?: string;
  sort?: string;
  order?: "asc" | "desc";
} & Record<string, string | number | undefined>;

/** টাকা API তে string decimal ("12500.00") */
export type Money = string;
