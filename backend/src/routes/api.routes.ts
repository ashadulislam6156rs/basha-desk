import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { apiRateLimit } from "../middleware/rate-limit.js";
import { accessRouter } from "../modules/access/access.routes.js";
import { agreementsRouter, chargeTypesRouter } from "../modules/agreements/agreements.routes.js";
import { auditRouter } from "../modules/audit/audit.routes.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { depositsRouter } from "../modules/deposits/deposits.routes.js";
import { expensesRouter } from "../modules/expenses/expenses.routes.js";
import { importsRouter } from "../modules/imports/imports.routes.js";
import { invoicesRouter } from "../modules/billing/invoices.routes.js";
import { ledgerRouter } from "../modules/ledger/ledger.routes.js";
import { maintenanceRouter } from "../modules/maintenance/maintenance.routes.js";
import { notificationsRouter } from "../modules/notifications/notifications.routes.js";
import { noticesRouter } from "../modules/notices/notices.routes.js";
import { paymentsRouter } from "../modules/payments/payments.routes.js";
import { platformRouter } from "../modules/platform/platform.routes.js";
import { workspaceSubscriptionRouter } from "../modules/subscription/workspace-subscription.routes.js";
import { reportsRouter } from "../modules/reports/reports.routes.js";
import { siteContentRouter } from "../modules/site-content/site-content.routes.js";
import { buildingsRouter, floorsRouter } from "../modules/properties/buildings.routes.js";
import { propertiesRouter } from "../modules/properties/properties.routes.js";
import { rentersRouter } from "../modules/renters/renters.routes.js";
import { spacesRouter } from "../modules/spaces/spaces.routes.js";
import { spaceTypesRouter } from "../modules/space-types/space-types.routes.js";

export const apiRouter = Router();

apiRouter.use(apiRateLimit);
apiRouter.use("/platform", platformRouter);
apiRouter.use("/subscription", workspaceSubscriptionRouter);
apiRouter.use("/site-content", siteContentRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/access", accessRouter);
apiRouter.use("/properties", propertiesRouter);
apiRouter.use("/buildings", buildingsRouter);
apiRouter.use("/floors", floorsRouter);
apiRouter.use("/spaces", spacesRouter);
apiRouter.use("/space-types", spaceTypesRouter);
apiRouter.use("/renters", rentersRouter);
apiRouter.use("/agreements", agreementsRouter);
apiRouter.use("/charge-types", chargeTypesRouter);
apiRouter.use("/invoices", invoicesRouter);
apiRouter.use("/payments", paymentsRouter);
apiRouter.use("/deposits", depositsRouter);
apiRouter.use("/expenses", expensesRouter);
apiRouter.use("/maintenance", maintenanceRouter);
apiRouter.use("/notices", noticesRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/ledger", ledgerRouter);
apiRouter.use("/reports", reportsRouter);
apiRouter.use("/audit-logs", auditRouter);
apiRouter.use("/imports", importsRouter);

apiRouter.get("/", (_request, response) => {
  response.json({ name: "Basha Desk API", version: "v1" });
});

// Public readiness check; does not expose database errors or credentials.
apiRouter.get("/public/status", async (_request, response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    response.json({
      service: "Basha Desk API",
      status: "ok",
      timestamp: new Date().toISOString(),
      checks: { api: "ok", database: "ok" },
    });
  } catch {
    response.status(503).json({
      service: "Basha Desk API",
      status: "degraded",
      timestamp: new Date().toISOString(),
      checks: { api: "ok", database: "unavailable" },
    });
  }
});
