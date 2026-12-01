// Mounted at /api/v1/platform/tenants, behind platformAuth + requireSuperAdmin (platform.routes.ts)
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { checkSlugAvailability, ProvisionTenantSchema, provisionTenant } from "./provisioning.service.js";
import {
  changeTenantPlan,
  createOwnerPasswordResetLink,
  getTenantDetail,
  listTenants,
  reactivateTenant,
  regenerateOwnerSetup,
  suspendTenant,
  type PlatformActor,
} from "./tenant-admin.service.js";

export const platformTenantsRouter = Router();

const actorOf = (request: Request, response: Response): PlatformActor => ({
  platformUserId: response.locals.platformUser.id,
  ip: request.ip,
  requestId: String(request.id),
});
const tenantId = (request: Request) => z.string().uuid().parse(request.params.id);

platformTenantsRouter.get("/", async (request, response) => {
  const query = parseListQuery(request.query, ["createdAt", "name", "slug", "status"], "createdAt");
  const filters = z
    .object({
      status: z.enum(["PROVISIONING", "PROVISION_FAILED", "READY", "SUSPENDED", "CANCELLED", "ARCHIVED"]).optional(),
      plan: z.string().trim().toUpperCase().max(40).optional(),
    })
    .parse(request.query);
  response.json(await listTenants(query, { status: filters.status, planCode: filters.plan }));
});

platformTenantsRouter.get("/slug-availability", async (request, response) => {
  const slug = z.string().max(64).parse(request.query.slug ?? "");
  response.json(await checkSlugAvailability(slug));
});

// Pilot ক্লায়েন্টদের Platform Admin নিজে onboard করবে; self-signup একই provisionTenant() ব্যবহার করবে।
// owner.password বাদ দিলে response এ ownerSetup.setupUrl আসে, সেটা Owner কে পাঠান।
platformTenantsRouter.post("/", async (request, response) => {
  const input = ProvisionTenantSchema.parse(request.body);
  const result = await provisionTenant(input, { kind: "platform_admin", ...actorOf(request, response) });
  response.status(201).json(result);
});

platformTenantsRouter.get("/:id", async (request, response) => {
  response.json(await getTenantDetail(tenantId(request)));
});

platformTenantsRouter.post("/:id/suspend", async (request, response) => {
  const { reason } = z.object({ reason: z.string().trim().min(3).max(500) }).parse(request.body);
  response.json(await suspendTenant(tenantId(request), reason, actorOf(request, response)));
});

platformTenantsRouter.post("/:id/reactivate", async (request, response) => {
  response.json(await reactivateTenant(tenantId(request), actorOf(request, response)));
});

platformTenantsRouter.patch("/:id/plan", async (request, response) => {
  const { planCode } = z.object({ planCode: z.string().trim().toUpperCase().min(2).max(40) }).parse(request.body);
  response.json(await changeTenantPlan(tenantId(request), planCode, actorOf(request, response)));
});

platformTenantsRouter.post("/:id/owner-setup-link", async (request, response) => {
  response.status(201).json(await regenerateOwnerSetup(tenantId(request), actorOf(request, response)));
});

platformTenantsRouter.post("/:id/owner-password-reset-link", async (request, response) => {
  response.status(201).json(await createOwnerPasswordResetLink(tenantId(request), actorOf(request, response)));
});
