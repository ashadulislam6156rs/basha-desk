import { Router, type RequestHandler } from "express";
import { AppError } from "../../common/app-error.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantSession } from "../auth/auth.middleware.js";

export const workspaceSubscriptionRouter = Router();
workspaceSubscriptionRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
workspaceSubscriptionRouter.use(resolveTenantContext, requireTenantSession);

const requireWorkspaceOwner: RequestHandler = (_request, response, next) => {
  if (response.locals.tenantAuth?.membership.role.code !== "OWNER") {
    next(new AppError(403, "ERR_PERMISSION_DENIED", "Forbidden", "Only the workspace owner can view subscription billing."));
    return;
  }
  next();
};

workspaceSubscriptionRouter.get(
  "/",
  requireWorkspaceOwner,
  tenantHandler(async (_request, tx, actor) => {
    const [tenant, subscription, invoices] = await Promise.all([
      tx.tenant.findUnique({ where: { id: actor.tenantId }, select: { id: true, slug: true, name: true, status: true, currency: true } }),
      tx.subscription.findFirst({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: "desc" },
        include: {
          plan: {
            select: {
              code: true,
              nameBn: true,
              nameEn: true,
              priceMonthly: true,
              currency: true,
              planEntitlementsByPlan: { select: { key: true, valueInt: true, valueBool: true, isUnlimited: true } },
            },
          },
        },
      }),
      tx.platformInvoice.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: "desc" },
        include: {
          platformPaymentsByPlatformInvoice: {
            orderBy: { paidAt: "desc" },
            take: 1,
            select: { id: true, amount: true, method: true, reference: true, paidAt: true },
          },
        },
      }),
    ]);
    return { tenant, subscription, invoices };
  }, { raw: true }),
);
