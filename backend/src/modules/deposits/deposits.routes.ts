import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { depositAdjustSchema, depositListFilterSchema } from "./deposits.validation.js";
import { adjustDepositToInvoice, getDepositById, listDeposits } from "./deposits.service.js";

// /api/v1/deposits — deposit.view; adjust = deposit.approve.
// RECEIVED/REFUNDED/FORFEITED এখনো /agreements/:id/deposit/transactions এ।
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);

export const depositsRouter = Router();
depositsRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
depositsRouter.use(resolveTenantContext, requireTenantSession);

depositsRouter.get(
  "/",
  ...can("deposit.view"),
  tenantHandler((req, tx, actor) => listDeposits(tx, actor, parseListQuery(req.query, ["balance", "agreementNumber"], "balance"), depositListFilterSchema.parse(req.query)), { raw: true }),
);
depositsRouter.get("/:id", ...can("deposit.view"), tenantHandler((req, tx, actor) => getDepositById(tx, actor, id(req))));
depositsRouter.post(
  "/:id/adjust",
  ...can("deposit.approve", true),
  tenantHandler((req, tx, actor) => adjustDepositToInvoice(tx, actor, id(req), depositAdjustSchema.parse(req.body)), { status: 201 }),
);
