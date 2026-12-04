// Mounted at /api/v1/platform/billing, behind platformAuth + requireSuperAdmin (platform.routes.ts)
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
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
const planId = (request: Request) => z.string().uuid().parse(request.params.id);
const entitlementKeys = ["max_properties", "max_spaces", "max_staff_users", "sms_monthly", "custom_domain", "data_import", "ai_assistant"] as const;
const integerEntitlementKeys = new Set(["max_properties", "max_spaces", "max_staff_users", "sms_monthly"]);
const EntitlementInput = z.object({
  key: z.enum(entitlementKeys), valueInt: z.number().int().nonnegative().nullable(), valueBool: z.boolean().nullable(), isUnlimited: z.boolean(),
}).superRefine((value, ctx) => {
  const intKey = integerEntitlementKeys.has(value.key);
  if (intKey && (value.valueBool !== null || (!value.isUnlimited && value.valueInt === null))) ctx.addIssue({ code: "custom", message: `${value.key} requires an integer limit or unlimited`, path: ["valueInt"] });
  if (!intKey && (value.valueInt !== null || value.isUnlimited || value.valueBool === null)) ctx.addIssue({ code: "custom", message: `${value.key} requires a boolean value`, path: ["valueBool"] });
});
const PlanInput = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_]{1,39}$/),
  nameBn: z.string().trim().min(2).max(100),
  nameEn: z.string().trim().min(2).max(100),
  priceMonthly: z.number().positive().max(100_000_000).nullable(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("BDT"),
  isActive: z.boolean().default(true),
  entitlements: z.array(EntitlementInput).length(entitlementKeys.length).refine((items) => new Set(items.map((item) => item.key)).size === entitlementKeys.length, "Each entitlement must appear exactly once"),
});

async function savePlan(plan: z.infer<typeof PlanInput>, actor: PlatformActor, id?: string) {
  return prisma.$transaction(async (tx) => {
    const existing = id ? await tx.plan.findUnique({ where: { id }, include: { planEntitlementsByPlan: true } }) : null;
    if (id && !existing) throw new AppError(404, "ERR_PLAN_NOT_FOUND", "Not Found", "Platform plan not found.");
    if (existing && existing.code !== plan.code) throw new AppError(409, "ERR_PLAN_CODE_IMMUTABLE", "Conflict", "Plan code cannot be changed after creation.");
    const conflict = await tx.plan.findFirst({ where: { code: plan.code, ...(id ? { id: { not: id } } : {}) }, select: { id: true } });
    if (conflict) throw new AppError(409, "ERR_PLAN_CODE_EXISTS", "Conflict", "A plan with this code already exists.");
    const saved = existing
      ? await tx.plan.update({ where: { id }, data: { nameBn: plan.nameBn, nameEn: plan.nameEn, priceMonthly: plan.priceMonthly, currency: plan.currency, isActive: plan.isActive } })
      : await tx.plan.create({ data: { code: plan.code, nameBn: plan.nameBn, nameEn: plan.nameEn, priceMonthly: plan.priceMonthly, currency: plan.currency, isActive: plan.isActive } });
    for (const entitlement of plan.entitlements) {
      await tx.planEntitlement.upsert({
        where: { planId_key: { planId: saved.id, key: entitlement.key } },
        create: { planId: saved.id, ...entitlement },
        update: { valueInt: entitlement.valueInt, valueBool: entitlement.valueBool, isUnlimited: entitlement.isUnlimited },
      });
    }
    await tx.platformAuditLog.create({ data: {
      platformUserId: actor.platformUserId, action: id ? "platform.plan.update" : "platform.plan.create",
      entityType: "plan", entityId: saved.id,
      before: existing ? { code: existing.code, nameBn: existing.nameBn, nameEn: existing.nameEn, priceMonthly: existing.priceMonthly?.toString() ?? null, isActive: existing.isActive, entitlements: existing.planEntitlementsByPlan } : undefined,
      after: { ...plan, priceMonthly: plan.priceMonthly, entitlements: plan.entitlements }, ip: actor.ip, requestId: actor.requestId,
    } });
    return tx.plan.findUniqueOrThrow({ where: { id: saved.id }, include: { planEntitlementsByPlan: { select: { key: true, valueInt: true, valueBool: true, isUnlimited: true } } } });
  });
}

platformBillingRouter.get("/plans", async (request, response) => {
  const includeInactive = z.enum(["true", "false"]).default("false").parse(request.query.includeInactive) === "true";
  const plans = await prisma.plan.findMany({
    where: includeInactive ? undefined : { isActive: true },
    orderBy: [{ priceMonthly: { sort: "asc", nulls: "last" } }, { code: "asc" }],
    include: { planEntitlementsByPlan: { select: { key: true, valueInt: true, valueBool: true, isUnlimited: true } } },
  });
  response.json({
    data: plans.map(({ planEntitlementsByPlan, ...plan }) => ({ ...plan, entitlements: planEntitlementsByPlan })),
    trialMonths: env.TENANT_TRIAL_MONTHS,
    graceDays: env.TENANT_GRACE_DAYS,
  });
});

platformBillingRouter.post("/plans", async (request, response) => {
  const plan = await savePlan(PlanInput.parse(request.body), actorOf(request, response));
  response.status(201).json({ plan });
});

platformBillingRouter.patch("/plans/:id", async (request, response) => {
  const plan = await savePlan(PlanInput.parse(request.body), actorOf(request, response), planId(request));
  response.json({ plan });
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
