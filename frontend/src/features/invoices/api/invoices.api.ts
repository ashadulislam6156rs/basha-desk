import { cleanParams } from "@/hooks/use-list-params";
import { apiClient } from "@/lib/api/axios-instance";
import type { ListParams, Money, Paginated } from "@/lib/api/types";

export type InvoiceStatus = "DRAFT" | "ISSUED" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "VOID";

export type InvoiceListItem = {
  id: string;
  number: string | null;
  status: InvoiceStatus;
  source: "AUTO" | "MANUAL";
  periodStart: string;
  periodEnd: string;
  issueDate: string | null;
  dueDate: string;
  total: Money;
  paidAmount: Money;
  balanceDue: Money;
  property: { id: string; name: string };
  renter: { id: string; fullName: string; phone: string };
  agreement: { id: string; number: string };
};

export type InvoiceList = Paginated<InvoiceListItem> & { totals: { billed: Money; paid: Money; due: Money } };

export async function listInvoices(params: ListParams) {
  const res = await apiClient.get<InvoiceList>("/invoices", { params: cleanParams(params) });
  return res.data;
}
