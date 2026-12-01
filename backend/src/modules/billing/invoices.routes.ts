import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { scopedPropertyIds } from "../../common/tenant-actor.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { todayIn } from "./invoice-calc.js";
import {
  billableAgreementsWhere,
  createManualInvoice,
  deleteDraftInvoice,
  generateForAgreement,
  getInvoice,
  issueInvoice,
  listInvoices,
  markOverdue,
  updateDraftInvoice,
  voidInvoice,
} from "./invoices.service.js";
import {
  generateSchema,
  invoiceListFilterSchema,
  invoiceVersionSchema,
  invoiceVoidSchema,
  manualInvoiceCreateSchema,
  manualInvoiceUpdateSchema,
} from "./invoices.validation.js";

// /api/v1/invoices — invoice.view/create/edit/delete; issue + generate = invoice.approve; void = invoice.void
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);

export const invoicesRouter = Router();
invoicesRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
invoicesRouter.use(resolveTenantContext, requireTenantSession);

invoicesRouter.get(
  "/",
  ...can("invoice.view"),
  tenantHandler(
    (req, tx, actor) =>
      listInvoices(
        tx,
        actor,
        parseListQuery(req.query, ["dueDate", "periodStart", "issueDate", "number", "total", "createdAt"], "dueDate"),
        invoiceListFilterSchema.parse(req.query),
      ),
    { raw: true },
  ),
);

// এখনই বাকি মাসগুলোর invoice বানানো (job এর অপেক্ষা না করে; idempotent) + overdue হালনাগাদ
invoicesRouter.post(
  "/generate",
  ...can("invoice.approve", true),
  tenantHandler(async (req, tx, actor) => {
    const { agreementId } = generateSchema.parse(req.body ?? {});
    const today = todayIn(actor.timezone);
    const scoped = scopedPropertyIds(actor.scope);
    const agreements = await tx.agreement.findMany({
      where: {
        ...billableAgreementsWhere(actor.tenantId, today),
        ...(agreementId ? { id: agreementId } : {}),
        ...(scoped ? { propertyId: scoped } : {}),
      },
      select: { id: true },
    });
    const created: string[] = [];
    for (const a of agreements) created.push(...(await generateForAgreement(tx, actor, a.id, today)));
    return { agreements: agreements.length, created: created.length, invoiceIds: created, markedOverdue: await markOverdue(tx, actor.tenantId, today) };
  }),
);

invoicesRouter.post(
  "/",
  ...can("invoice.create", true),
  tenantHandler((req, tx, actor) => createManualInvoice(tx, actor, manualInvoiceCreateSchema.parse(req.body)), { status: 201 }),
);
invoicesRouter.get("/:id", ...can("invoice.view"), tenantHandler((req, tx, actor) => getInvoice(tx, actor, id(req))));
invoicesRouter.patch(
  "/:id",
  ...can("invoice.edit", true),
  tenantHandler((req, tx, actor) => updateDraftInvoice(tx, actor, id(req), manualInvoiceUpdateSchema.parse(req.body))),
);
invoicesRouter.delete("/:id", ...can("invoice.delete", true), tenantHandler((req, tx, actor) => deleteDraftInvoice(tx, actor, id(req))));
invoicesRouter.post(
  "/:id/issue",
  ...can("invoice.approve", true),
  tenantHandler((req, tx, actor) => issueInvoice(tx, actor, id(req), invoiceVersionSchema.parse(req.body).version, todayIn(actor.timezone))),
);
invoicesRouter.post(
  "/:id/void",
  ...can("invoice.void", true),
  tenantHandler((req, tx, actor) => voidInvoice(tx, actor, id(req), invoiceVoidSchema.parse(req.body))),
);
