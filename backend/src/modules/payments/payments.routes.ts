import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { todayIn } from "../billing/invoice-calc.js";
import { paymentCreateSchema, paymentListFilterSchema, paymentVoidSchema } from "./payments.validation.js";
import { getPayment, listPayments, recordPayment, voidPayment } from "./payments.service.js";

// /api/v1/payments — payment.view/create/void (payment immutable, তাই edit নেই)
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);

export const paymentsRouter = Router();
paymentsRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
paymentsRouter.use(resolveTenantContext, requireTenantSession);

paymentsRouter.get(
  "/",
  ...can("payment.view"),
  tenantHandler((req, tx, actor) => listPayments(tx, actor, parseListQuery(req.query, ["paidAt", "amount", "receiptNumber", "createdAt"], "paidAt"), paymentListFilterSchema.parse(req.query)), { raw: true }),
);
paymentsRouter.post(
  "/",
  ...can("payment.create", true),
  tenantHandler((req, tx, actor) => {
    const key = req.header("Idempotency-Key")?.trim();
    return recordPayment(tx, actor, { ...paymentCreateSchema.parse(req.body), ...(key ? { idempotencyKey: key.slice(0, 120) } : {}) });
  }, { status: 201 }),
);
paymentsRouter.get("/:id", ...can("payment.view"), tenantHandler((req, tx, actor) => getPayment(tx, actor, id(req))));
paymentsRouter.post(
  "/:id/void",
  ...can("payment.void", true),
  tenantHandler((req, tx, actor) => voidPayment(tx, actor, id(req), paymentVoidSchema.parse(req.body), todayIn(actor.timezone))),
);
