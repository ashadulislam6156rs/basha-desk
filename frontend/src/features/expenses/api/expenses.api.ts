import { cleanParams } from "@/hooks/use-list-params";
import { apiClient } from "@/lib/api/axios-instance";
import type { DataEnvelope, ListParams, PageMeta } from "@/lib/api/types";

export type ExpenseCategory = { id: string; code: string; nameBn: string; nameEn: string; isActive: boolean };
export type Expense = { id: string; amount: string; currency: string; expenseDate: string; description: string | null; status: "RECORDED" | "VOID"; voidReason: string | null; hasReceipt: boolean; category: ExpenseCategory; property: { id: string; name: string } | null; createdBy: { id: string; name: string } };
export async function listExpenses(params: ListParams) { const r = await apiClient.get<{ items: Expense[]; meta: PageMeta & { totalRecorded: string } }>("/expenses", { params: cleanParams(params) }); return r.data; }
export async function listExpenseCategories() { const r = await apiClient.get<DataEnvelope<ExpenseCategory[]>>("/expenses/categories"); return r.data.data; }
export async function createExpense(input: { propertyId?: string | null; categoryId: string; amount: string; expenseDate: string; description?: string | null }) { const r = await apiClient.post<DataEnvelope<Expense>>("/expenses", input); return r.data.data; }
export async function createExpenseCategory(input: { code: string; nameBn: string; nameEn: string }) { const r = await apiClient.post<DataEnvelope<ExpenseCategory>>("/expenses/categories", input); return r.data.data; }
export async function updateExpenseCategory(id: string, input: { nameBn?: string; nameEn?: string; isActive?: boolean }) { const r = await apiClient.patch<DataEnvelope<ExpenseCategory>>(`/expenses/categories/${id}`, input); return r.data.data; }
export async function voidExpense(id: string, reason: string) { const r = await apiClient.post<DataEnvelope<Expense>>(`/expenses/${id}/void`, { reason }); return r.data.data; }
export async function uploadExpenseReceipt(id: string, file: File) { const r = await apiClient.post<DataEnvelope<unknown>>(`/expenses/${id}/receipt`, file, { headers: { "Content-Type": "application/octet-stream", "X-Document-Name": encodeURIComponent(file.name), "X-Document-Mime": file.type }, timeout: 60_000 }); return r.data.data; }
export async function downloadExpenseReceipt(id: string, name: string) { const r = await apiClient.get<Blob>(`/expenses/${id}/receipt`, { responseType: "blob" }); const url = URL.createObjectURL(r.data); const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url); }
