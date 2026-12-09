import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { paginationMeta, type ListQuery } from "../../common/list-query.js";
import { postExpenseJournal, reverseJournalsOf } from "../ledger/ledger.service.js";
import { presentDocument, resolveStoredFile, storeDocument } from "../documents/documents.storage.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";

type Tx = Prisma.TransactionClient;
const D = Prisma.Decimal;

const expenseSelect = {
  id: true, amount: true, currency: true, expenseDate: true, description: true, status: true, voidReason: true, createdAt: true, propertyId: true, receiptDocumentId: true,
  category: { select: { id: true, code: true, nameBn: true, nameEn: true } },
  property: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.ExpenseSelect;

type ExpenseRow = Prisma.ExpenseGetPayload<{ select: typeof expenseSelect }>;
const present = ({ receiptDocumentId, ...e }: ExpenseRow) => ({ ...e, amount: e.amount.toFixed(2), hasReceipt: receiptDocumentId !== null });

const dateRange = (from?: Date, to?: Date) => (from || to ? { expenseDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {});

function scopeWhere(actor: TenantActor, propertyId?: string): Prisma.ExpenseWhereInput {
  const scoped = scopedPropertyIds(actor.scope);
  return { tenantId: actor.tenantId, ...(scoped ? { propertyId: scoped } : {}), ...(propertyId ? { propertyId } : {}) };
}

/** property না থাকলে (সাধারণ খরচ) শুধু সব-property scope এর user; থাকলে scope এর ভেতরে হতে হবে। */
async function checkProperty(tx: Tx, actor: TenantActor, propertyId: string | null | undefined) {
  if (!propertyId) {
    if (!actor.scope.all) throw new AppError(403, "ERR_PROPERTY_REQUIRED", "Forbidden", "Choose a property for this expense.");
    return;
  }
  const found = await tx.property.findFirst({ where: { id: propertyId, tenantId: actor.tenantId }, select: { id: true } });
  if (!found || !canAccessProperty(actor.scope, propertyId)) throw new AppError(404, "ERR_PROPERTY_NOT_FOUND", "Not Found", "Property not found.");
}

async function checkCategory(tx: Tx, actor: TenantActor, categoryId: string) {
  const c = await tx.expenseCategory.findFirst({ where: { id: categoryId, tenantId: actor.tenantId }, select: { isActive: true } });
  if (!c) throw new AppError(422, "ERR_EXPENSE_CATEGORY_INVALID", "Validation Error", "Expense category not found.");
  if (!c.isActive) throw new AppError(422, "ERR_EXPENSE_CATEGORY_INACTIVE", "Validation Error", "This expense category is inactive.");
}

export async function listExpenses(tx: Tx, actor: TenantActor, query: ListQuery, filter: { propertyId?: string; categoryId?: string; status?: "RECORDED" | "VOID"; from?: Date; to?: Date }) {
  const where: Prisma.ExpenseWhereInput = {
    ...scopeWhere(actor, filter.propertyId),
    ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
    ...(filter.status ? { status: filter.status } : {}),
    ...dateRange(filter.from, filter.to),
    ...(query.search ? { OR: [{ description: { contains: query.search, mode: "insensitive" } }, { category: { nameEn: { contains: query.search, mode: "insensitive" } } }, { category: { nameBn: { contains: query.search } } }] } : {}),
  };
  const [total, rows, sum] = await Promise.all([
    tx.expense.count({ where }),
    tx.expense.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take, select: expenseSelect }),
    tx.expense.aggregate({ where: { ...where, status: "RECORDED" }, _sum: { amount: true } }),
  ]);
  return { items: rows.map(present), meta: { ...paginationMeta(query.page, query.pageSize, total), totalRecorded: (sum._sum.amount ?? new D(0)).toFixed(2) } };
}

export async function expenseSummary(tx: Tx, actor: TenantActor, filter: { propertyId?: string; from?: Date; to?: Date }) {
  const where: Prisma.ExpenseWhereInput = { ...scopeWhere(actor, filter.propertyId), status: "RECORDED", ...dateRange(filter.from, filter.to) };
  const groups = await tx.expense.groupBy({ by: ["categoryId"], where, _sum: { amount: true }, _count: { _all: true } });
  const categories = await tx.expenseCategory.findMany({ where: { tenantId: actor.tenantId, id: { in: groups.map((g) => g.categoryId) } }, select: { id: true, code: true, nameBn: true, nameEn: true } });
  const byId = new Map(categories.map((c) => [c.id, c]));
  const items = groups
    .map((g) => ({ category: byId.get(g.categoryId) ?? null, count: g._count._all, total: (g._sum.amount ?? new D(0)).toFixed(2) }))
    .sort((a, b) => Number(b.total) - Number(a.total));
  const total = groups.reduce((s, g) => s.plus(g._sum.amount ?? 0), new D(0));
  return { total: total.toFixed(2), count: groups.reduce((s, g) => s + g._count._all, 0), byCategory: items };
}

async function findScopedExpense(tx: Tx, actor: TenantActor, id: string) {
  const e = await tx.expense.findFirst({ where: { id, tenantId: actor.tenantId }, select: expenseSelect });
  if (!e || (e.propertyId ? !canAccessProperty(actor.scope, e.propertyId) : !actor.scope.all)) throw new AppError(404, "ERR_EXPENSE_NOT_FOUND", "Not Found", "Expense not found.");
  return e;
}

export async function getExpense(tx: Tx, actor: TenantActor, id: string) {
  return present(await findScopedExpense(tx, actor, id));
}

export async function createExpense(tx: Tx, actor: TenantActor, input: { propertyId?: string | null; categoryId: string; amount: number; expenseDate: Date; description?: string | null }) {
  await checkProperty(tx, actor, input.propertyId);
  await checkCategory(tx, actor, input.categoryId);
  const e = await tx.expense.create({
    data: { tenantId: actor.tenantId, propertyId: input.propertyId ?? null, categoryId: input.categoryId, amount: input.amount, expenseDate: input.expenseDate, description: input.description?.trim() || null, createdById: actor.userId },
    select: { id: true },
  });
  const category = await tx.expenseCategory.findUniqueOrThrow({ where: { tenantId_id: { tenantId: actor.tenantId, id: input.categoryId } }, select: { code: true } });
  await postExpenseJournal(tx, actor, { expenseId: e.id, categoryCode: category.code, amount: input.amount, propertyId: input.propertyId ?? null });
  await writeAudit(tx, actor, "expense.create", "expense", e.id, { after: { amount: String(input.amount), categoryId: input.categoryId, propertyId: input.propertyId ?? null } });
  return getExpense(tx, actor, e.id);
}

export async function updateExpense(tx: Tx, actor: TenantActor, id: string, input: { propertyId?: string | null; categoryId?: string; amount?: number; expenseDate?: Date; description?: string | null }) {
  const before = await findScopedExpense(tx, actor, id);
  if (before.status !== "RECORDED") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "A voided expense cannot be edited.");
  if (input.propertyId !== undefined) await checkProperty(tx, actor, input.propertyId);
  if (input.categoryId && input.categoryId !== before.category.id) await checkCategory(tx, actor, input.categoryId);
  await tx.expense.update({
    where: { id },
    data: {
      ...(input.propertyId !== undefined ? { propertyId: input.propertyId } : {}),
      ...(input.categoryId ? { categoryId: input.categoryId } : {}),
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
      ...(input.expenseDate ? { expenseDate: input.expenseDate } : {}),
      ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
    },
  });
  if (input.amount !== undefined || input.categoryId || input.propertyId !== undefined) {
    // হিসাব বদলালে পুরনো journal উল্টে নতুনটা পোস্ট (ledger append-only)
    await reverseJournalsOf(tx, actor, { sourceType: "EXPENSE", sourceId: id }, "EXPENSE", "expense edited");
    const now = await tx.expense.findUniqueOrThrow({ where: { id }, select: { amount: true, propertyId: true, category: { select: { code: true } } } });
    await postExpenseJournal(tx, actor, { expenseId: id, categoryCode: now.category.code, amount: now.amount, propertyId: now.propertyId });
  }
  await writeAudit(tx, actor, "expense.update", "expense", id, { before: { amount: before.amount.toFixed(2), categoryId: before.category.id }, after: { ...(input.amount !== undefined ? { amount: String(input.amount) } : {}), ...(input.categoryId ? { categoryId: input.categoryId } : {}) } });
  return getExpense(tx, actor, id);
}

export async function voidExpense(tx: Tx, actor: TenantActor, id: string, input: { reason: string }) {
  const before = await findScopedExpense(tx, actor, id);
  const done = await tx.expense.updateMany({ where: { id, tenantId: actor.tenantId, status: "RECORDED" }, data: { status: "VOID", voidReason: input.reason } });
  if (done.count !== 1) throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "This expense is already void.");
  await reverseJournalsOf(tx, actor, { sourceType: "EXPENSE", sourceId: id }, "EXPENSE", input.reason);
  await writeAudit(tx, actor, "expense.void", "expense", id, { before: { status: before.status }, after: { status: "VOID", reason: input.reason } });
  return getExpense(tx, actor, id);
}

// ------------------------------------------------------------------ categories

export async function listExpenseCategories(tx: Tx, actor: TenantActor) {
  return tx.expenseCategory.findMany({ where: { tenantId: actor.tenantId }, orderBy: [{ isActive: "desc" }, { code: "asc" }] });
}

export async function createExpenseCategory(tx: Tx, actor: TenantActor, input: { code: string; nameBn: string; nameEn: string }) {
  const c = await tx.expenseCategory.create({ data: { tenantId: actor.tenantId, ...input } });
  await writeAudit(tx, actor, "expense_category.create", "expense_category", c.id, { after: { code: c.code } });
  return c;
}

export async function updateExpenseCategory(tx: Tx, actor: TenantActor, id: string, input: { nameBn?: string; nameEn?: string; isActive?: boolean }) {
  const found = await tx.expenseCategory.findFirst({ where: { id, tenantId: actor.tenantId }, select: { id: true } });
  if (!found) throw new AppError(404, "ERR_EXPENSE_CATEGORY_NOT_FOUND", "Not Found", "Expense category not found.");
  const c = await tx.expenseCategory.update({ where: { id }, data: input });
  await writeAudit(tx, actor, "expense_category.update", "expense_category", id, { after: input });
  return c;
}

// ------------------------------------------------------------------ receipt (document)

const receiptDoc = { id: true, storageKey: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true } as const;

/** Expense এর রসিদ বসায়/বদলায়। আগেরটা soft-delete হয়; পুরনো ফাইলের key ফেরত আসে (route মুছবে)। */
export async function attachExpenseReceipt(tx: Tx, actor: TenantActor, id: string, file: { name: string; mime: string; body: Buffer }) {
  const expense = await findScopedExpense(tx, actor, id);
  if (expense.status !== "RECORDED") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "A voided expense cannot take a receipt.");
  const previous = await tx.expense.findUnique({ where: { id }, select: { receiptDocument: { select: { id: true, storageKey: true } } } });
  const { doc } = await storeDocument(tx, actor, { folder: "expenses", name: file.name, mime: file.mime, body: file.body });
  await tx.expense.update({ where: { id }, data: { receiptDocumentId: doc.id } });
  if (previous?.receiptDocument) await tx.document.update({ where: { id: previous.receiptDocument.id }, data: { deletedAt: new Date() } });
  await writeAudit(tx, actor, "expense.receipt.attach", "expense", id, { after: { documentId: doc.id, name: doc.originalName } });
  return { receipt: presentDocument(doc), previousKey: previous?.receiptDocument?.storageKey ?? null };
}

export async function getExpenseReceipt(tx: Tx, actor: TenantActor, id: string) {
  await findScopedExpense(tx, actor, id);
  const row = await tx.expense.findUnique({ where: { id }, select: { receiptDocument: { select: { ...receiptDoc, deletedAt: true } } } });
  const doc = row?.receiptDocument;
  if (!doc || doc.deletedAt) throw new AppError(404, "ERR_DOCUMENT_NOT_FOUND", "Not Found", "This expense has no receipt.");
  return { document: doc, storageKey: await resolveStoredFile(doc) };
}

export async function removeExpenseReceipt(tx: Tx, actor: TenantActor, id: string) {
  const expense = await findScopedExpense(tx, actor, id);
  if (expense.status !== "RECORDED") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "A voided expense cannot be changed.");
  const row = await tx.expense.findUnique({ where: { id }, select: { receiptDocument: { select: { id: true, storageKey: true } } } });
  if (!row?.receiptDocument) throw new AppError(404, "ERR_DOCUMENT_NOT_FOUND", "Not Found", "This expense has no receipt.");
  await tx.expense.update({ where: { id }, data: { receiptDocumentId: null } });
  await tx.document.update({ where: { id: row.receiptDocument.id }, data: { deletedAt: new Date() } });
  await writeAudit(tx, actor, "expense.receipt.remove", "expense", id, { before: { documentId: row.receiptDocument.id } });
  return row.receiptDocument.storageKey;
}
