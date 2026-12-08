import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { claimOffer, workspaceOffers } from "../platform-billing/offers.service.js";
import { rateLimit } from "express-rate-limit";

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
    return { tenant, subscription, invoices, offers: await workspaceOffers(actor.tenantId) };
  }, { raw: true }),
);

// প্রোমো কোড বসানো (শুধু OWNER)। কোড আন্দাজ ঠেকাতে কড়া rate limit
const redeemLimit = rateLimit({
  windowMs: 10 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false,
  handler: (_request, response) => { response.status(429).json({ title: "Too Many Requests", status: 429, detail: "Too many attempts. Please try again later.", code: "ERR_RATE_LIMITED" }); },
});
workspaceSubscriptionRouter.post(
  "/offers/redeem",
  requireTrustedOrigin,
  redeemLimit,
  requireWorkspaceOwner,
  async (request, response) => {
    const { code } = z.object({ code: z.string().trim().min(3).max(40) }).parse(request.body);
    const result = await claimOffer(response.locals.tenantContext.id, { code }, "CODE", { platformUserId: null, ip: request.ip, requestId: String(request.id) });
    response.status(201).json({ offer: { name: result.offer.name } });
  },
);
