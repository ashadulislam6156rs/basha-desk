import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession } from "../auth/auth.middleware.js";
import { accountBalances, accountStatement, getJournal, listJournals, trialBalance } from "./ledger.service.js";

// /api/v1/ledger — শুধু পড়া (ledger.view); journal লেখা হয় ব্যবসায়িক কাজ (invoice/payment/…) থেকে, হাতে নয়
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).transform((v) => new Date(`${v}T00:00:00Z`));
const rangeSchema = z.object({ propertyId: z.string().uuid().optional(), from: day.optional(), to: day.optional() });
const journalFilterSchema = rangeSchema.extend({
  sourceType: z.enum(["INVOICE_ISSUED", "PAYMENT", "PAYMENT_VOID", "INVOICE_VOID", "DEPOSIT", "EXPENSE"]).optional(),
  sourceId: z.string().uuid().optional(),
});

export const ledgerRouter = Router();
ledgerRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
ledgerRouter.use(resolveTenantContext, requireTenantSession, requireTenantPermission("ledger.view"));

ledgerRouter.get("/accounts", tenantHandler((req, tx, actor) => accountBalances(tx, actor.tenantId, rangeSchema.parse(req.query))));
ledgerRouter.get("/accounts/:id/entries", tenantHandler((req, tx, actor) => accountStatement(tx, actor.tenantId, id(req), parseListQuery(req.query, ["createdAt"], "createdAt"), rangeSchema.parse(req.query)), { raw: true }));
ledgerRouter.get("/trial-balance", tenantHandler((req, tx, actor) => trialBalance(tx, actor.tenantId, rangeSchema.parse(req.query))));
ledgerRouter.get("/journals", tenantHandler((req, tx, actor) => listJournals(tx, actor.tenantId, parseListQuery(req.query, ["postedAt"], "postedAt"), journalFilterSchema.parse(req.query)), { raw: true }));
ledgerRouter.get("/journals/:id", tenantHandler((req, tx, actor) => getJournal(tx, actor.tenantId, id(req))));
