import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { apiRateLimit } from "../middleware/rate-limit.js";
import { accessRouter } from "../modules/access/access.routes.js";
import { agreementsRouter, chargeTypesRouter } from "../modules/agreements/agreements.routes.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { invoicesRouter } from "../modules/billing/invoices.routes.js";
import { paymentsRouter } from "../modules/payments/payments.routes.js";
import { platformRouter } from "../modules/platform/platform.routes.js";
import { siteContentRouter } from "../modules/site-content/site-content.routes.js";
import { buildingsRouter, floorsRouter } from "../modules/properties/buildings.routes.js";
import { propertiesRouter } from "../modules/properties/properties.routes.js";
import { rentersRouter } from "../modules/renters/renters.routes.js";
import { spacesRouter } from "../modules/spaces/spaces.routes.js";
import { spaceTypesRouter } from "../modules/space-types/space-types.routes.js";

export const apiRouter = Router();

apiRouter.use(apiRateLimit);
apiRouter.use("/platform", platformRouter);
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
