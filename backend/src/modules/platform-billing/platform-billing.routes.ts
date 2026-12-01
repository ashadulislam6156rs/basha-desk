// Mounted at /api/v1/platform/billing, behind platformAuth + requireSuperAdmin (platform.routes.ts)
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { env } from "../../config/env.js";
import { prisma } from "../../db/prisma.js";
import {
  CreatePlatformInvoiceSchema,
  createPlatformInvoice,
  listPlatformInvoices,
  MarkPaidSchema,
  markPlatformInvoicePaid,
  voidPlatformInvoice,
  type PlatformActor,
} from "./platform-billing.service.js";

export const platformBillingRouter = Router();

const actorOf = (request: Request, response: Response): PlatformActor => ({
  platformUserId: response.locals.platformUser.id,
  ip: request.ip,
  requestId: String(request.id),
});
const invoiceId = (request: Request) => z.string().uuid().parse(request.params.id);

platformBillingRouter.get("/plans", async (_request, response) => {
  const plans = await prisma.plan.findMany({
    where: { isActive: true },
    orderBy: [{ priceMonthly: { sort: "asc", nulls: "last" } }, { code: "asc" }],
    include: { planEntitlementsByPlan: { select: { key: true, valueInt: true, valueBool: true, isUnlimited: true } } },
  });
  response.json({
    data: plans.map(({ planEntitlementsByPlan, ...plan }) => ({ ...plan, entitlements: planEntitlementsByPlan })),
    trialMonths: env.TENANT_TRIAL_MONTHS,
    graceDays: env.TENANT_GRACE_DAYS,
  });
});

platformBillingRouter.get("/invoices", async (request, response) => {
  const query = parseListQuery(request.query, ["createdAt", "dueDate", "number", "amount"], "createdAt");
  const filters = z
    .object({
      tenantId: z.string().uuid().optional(),
      status: z.enum(["DRAFT", "ISSUED", "PAID", "VOID"]).optional(),
    })
    .parse(request.query);
  response.json(await listPlatformInvoices(query, filters));
});

platformBillingRouter.post("/invoices", async (request, response) => {
  const input = CreatePlatformInvoiceSchema.parse(request.body);
  response.status(201).json(await createPlatformInvoice(input, actorOf(request, response)));
});

platformBillingRouter.post("/invoices/:id/mark-paid", async (request, response) => {
  const input = MarkPaidSchema.parse(request.body);
  response.json(await markPlatformInvoicePaid(invoiceId(request), input, actorOf(request, response)));
});

platformBillingRouter.post("/invoices/:id/void", async (request, response) => {
  const { reason } = z.object({ reason: z.string().trim().min(3).max(500) }).parse(request.body);
  response.json(await voidPlatformInvoice(invoiceId(request), reason, actorOf(request, response)));
});
