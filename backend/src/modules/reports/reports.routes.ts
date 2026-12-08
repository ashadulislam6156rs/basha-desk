import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { runInTenant } from "../../common/tenant-handler.js";
import type { TenantActor } from "../../common/tenant-actor.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession } from "../auth/auth.middleware.js";
import { toCsv } from "./reports.csv.js";
import { collectionReport, duesReport, occupancyReport, profitLossReport, rentRollReport, summaryReport, type Report } from "./reports.service.js";
import type { Prisma } from "@prisma/client";

// /api/v1/reports — report.view; ?format=csv হলে report.export লাগে
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).transform((v) => new Date(`${v}T00:00:00Z`));
const querySchema = z.object({ propertyId: z.string().uuid().optional(), from: day.optional(), to: day.optional(), format: z.enum(["json", "csv"]).default("json") });

type Tx = Prisma.TransactionClient;
const report = (name: string, run: (tx: Tx, actor: TenantActor, q: z.infer<typeof querySchema>) => Promise<Report>): RequestHandler[] => [
  (req: Request, res: Response, next: NextFunction) => (req.query.format === "csv" ? requireTenantPermission("report.export")(req, res, next) : next()),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = querySchema.parse(req.query);
      const result = await runInTenant(req, res, (tx, actor) => run(tx, actor, q));
      if (q.format === "csv") {
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`);
        res.send(toCsv(result.table.columns, result.table.rows));
        return;
      }
      res.json({ data: result.data });
    } catch (error) { next(error); }
  },
];

export const reportsRouter = Router();
reportsRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
reportsRouter.use(resolveTenantContext, requireTenantSession, requireTenantPermission("report.view"));

reportsRouter.get("/summary", ...report("summary", summaryReport));
reportsRouter.get("/rent-roll", ...report("rent-roll", rentRollReport));
reportsRouter.get("/dues", ...report("dues", duesReport));
reportsRouter.get("/collection", ...report("collection", collectionReport));
reportsRouter.get("/occupancy", ...report("occupancy", occupancyReport));
reportsRouter.get("/profit-loss", ...report("profit-loss", profitLossReport));
