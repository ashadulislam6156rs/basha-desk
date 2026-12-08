import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { downloadHandler, rawFileBody, uploadedFile } from "../documents/documents.http.js";
import { removeStoredDocument } from "../documents/documents.storage.js";
import { runInTenant, tenantHandler, type UniqueConflict } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import {
  categoryCreateSchema, categoryUpdateSchema, expenseCreateSchema, expenseListFilterSchema, expenseSummaryFilterSchema, expenseUpdateSchema, expenseVoidSchema,
} from "./expenses.validation.js";
import {
  attachExpenseReceipt, createExpense, createExpenseCategory, getExpenseReceipt, removeExpenseReceipt, expenseSummary, getExpense, listExpenseCategories, listExpenses, updateExpense, updateExpenseCategory, voidExpense,
} from "./expenses.service.js";

// /api/v1/expenses — expense.view/create/edit/void; category ব্যবস্থাপনা = expense.edit
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);
const duplicateCode: UniqueConflict = { code: "ERR_EXPENSE_CATEGORY_EXISTS", detail: "An expense category with this code already exists." };

export const expensesRouter = Router();
expensesRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
expensesRouter.use(resolveTenantContext, requireTenantSession);

// "/categories" ও "/summary" অবশ্যই "/:id" এর আগে
expensesRouter.get("/categories", ...can("expense.view"), tenantHandler((_req, tx, actor) => listExpenseCategories(tx, actor)));
expensesRouter.post("/categories", ...can("expense.edit", true), tenantHandler((req, tx, actor) => createExpenseCategory(tx, actor, categoryCreateSchema.parse(req.body)), { status: 201, conflict: duplicateCode }));
expensesRouter.patch("/categories/:id", ...can("expense.edit", true), tenantHandler((req, tx, actor) => updateExpenseCategory(tx, actor, id(req), categoryUpdateSchema.parse(req.body))));
expensesRouter.get("/summary", ...can("expense.view"), tenantHandler((req, tx, actor) => expenseSummary(tx, actor, expenseSummaryFilterSchema.parse(req.query))));

expensesRouter.get(
  "/",
  ...can("expense.view"),
  tenantHandler((req, tx, actor) => listExpenses(tx, actor, parseListQuery(req.query, ["expenseDate", "amount", "createdAt"], "expenseDate"), expenseListFilterSchema.parse(req.query)), { raw: true }),
);
expensesRouter.post("/", ...can("expense.create", true), tenantHandler((req, tx, actor) => createExpense(tx, actor, expenseCreateSchema.parse(req.body)), { status: 201 }));
expensesRouter.get("/:id", ...can("expense.view"), tenantHandler((req, tx, actor) => getExpense(tx, actor, id(req))));
expensesRouter.patch("/:id", ...can("expense.edit", true), tenantHandler((req, tx, actor) => updateExpense(tx, actor, id(req), expenseUpdateSchema.parse(req.body))));
expensesRouter.post("/:id/void", ...can("expense.void", true), tenantHandler((req, tx, actor) => voidExpense(tx, actor, id(req), expenseVoidSchema.parse(req.body))));

// রসিদ (PDF/JPEG/PNG/WebP, ≤১০MB): application/octet-stream + x-document-name / x-document-mime header
expensesRouter.post("/:id/receipt", ...can("expense.edit", true), rawFileBody, async (req, res, next) => {
  try {
    const file = uploadedFile(req);
    const { receipt, previousKey } = await runInTenant(req, res, (tx, actor) => attachExpenseReceipt(tx, actor, id(req), file));
    if (previousKey) await removeStoredDocument(previousKey);
    res.status(201).json({ data: receipt });
  } catch (error) { next(error); }
});
expensesRouter.get("/:id/receipt", ...can("expense.view"), downloadHandler((req, tx, actor) => getExpenseReceipt(tx, actor, id(req))));
expensesRouter.delete("/:id/receipt", ...can("expense.edit", true), async (req, res, next) => {
  try {
    const key = await runInTenant(req, res, (tx, actor) => removeExpenseReceipt(tx, actor, id(req)));
    await removeStoredDocument(key);
    res.status(204).end();
  } catch (error) { next(error); }
});
