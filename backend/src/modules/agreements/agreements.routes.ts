import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { listRentAdvances, recordRentAdvance } from "../payments/payments.service.js";
import {
  activateAgreement,
  addCharge,
  cancelAgreement,
  createAgreement,
  createChargeType,
  deleteChargeType,
  deleteDraftAgreement,
  endAgreement,
  endCharge,
  getAgreement,
  getDeposit,
  giveNotice,
  listAgreements,
  listChargeTypes,
  recordDepositTxn,
  updateAgreement,
  updateChargeType,
  withdrawNotice,
} from "./agreements.service.js";
import {
  agreementActivateSchema,
  agreementCancelSchema,
  agreementCreateSchema,
  agreementEndSchema,
  agreementListFilterSchema,
  agreementNoticeSchema,
  agreementUpdateSchema,
  chargeAddSchema,
  chargeEndSchema,
  chargeTypeCreateSchema,
  chargeTypeUpdateSchema,
  depositTxnSchema,
} from "./agreements.validation.js";

const uuid = (request: Request, key = "id") => z.string().uuid().parse(request.params[key]);
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);

function base() {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.use(resolveTenantContext, requireTenantSession);
  return router;
}

// ---------------- /api/v1/agreements
// permission: view/create/edit; activate = agreement.approve; cancel = agreement.void; draft মোছা = agreement.delete
export const agreementsRouter = base();

agreementsRouter.get(
  "/",
  ...can("agreement.view"),
  tenantHandler(
    (req, tx, actor) =>
      listAgreements(
        tx,
        actor,
        parseListQuery(req.query, ["number", "startDate", "createdAt", "status"], "createdAt"),
        agreementListFilterSchema.parse(req.query),
      ),
    { raw: true },
  ),
);
agreementsRouter.post(
  "/book",
  ...can("agreement.create", true),
  tenantHandler((req, tx, actor) => createAgreement(tx, actor, agreementCreateSchema.parse(req.body)), { status: 201 }),
);
agreementsRouter.post(
  "/",
  ...can("agreement.create", true),
  tenantHandler((req, tx, actor) => createAgreement(tx, actor, agreementCreateSchema.parse(req.body)), { status: 201 }),
);
agreementsRouter.get("/:id", ...can("agreement.view"), tenantHandler((req, tx, actor) => getAgreement(tx, actor, uuid(req))));
agreementsRouter.patch(
  "/:id",
  ...can("agreement.edit", true),
  tenantHandler((req, tx, actor) => updateAgreement(tx, actor, uuid(req), agreementUpdateSchema.parse(req.body))),
);
agreementsRouter.get("/:id/rent-advances", ...can("payment.view"), tenantHandler((req, tx, actor) => listRentAdvances(tx, actor, uuid(req))));
agreementsRouter.post(
  "/:id/rent-advances",
  ...can("payment.create", true),
  tenantHandler((req, tx, actor) => recordRentAdvance(tx, actor, uuid(req), z.object({
    amount: z.coerce.number().positive().max(1_000_000_000).refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6),
    targetMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    method: z.enum(["CASH", "BKASH", "NAGAD", "ROCKET", "BANK", "CARD", "OTHER"]),
    reference: z.string().trim().max(120).optional(),
    paidAt: z.coerce.date().optional(),
    notes: z.string().trim().max(500).optional(),
  }).parse(req.body)), { status: 201 }),
);
agreementsRouter.delete("/:id", ...can("agreement.delete", true), tenantHandler((req, tx, actor) => deleteDraftAgreement(tx, actor, uuid(req))));

agreementsRouter.post(
  "/:id/activate",
  ...can("agreement.approve", true),
  (req, res, next) => req.body?.depositReceived ? requireTenantPermission("deposit.create")(req, res, next) : next(),
  tenantHandler((req, tx, actor) => activateAgreement(tx, actor, uuid(req), agreementActivateSchema.parse(req.body))),
);
agreementsRouter.post(
  "/:id/notice",
  ...can("agreement.edit", true),
  tenantHandler((req, tx, actor) => giveNotice(tx, actor, uuid(req), agreementNoticeSchema.parse(req.body))),
);
agreementsRouter.post(
  "/:id/withdraw-notice",
  ...can("agreement.edit", true),
  tenantHandler((req, tx, actor) => {
    const input = z.object({ version: z.coerce.number().int().min(1), endDate: agreementNoticeSchema.shape.plannedEndDate.nullable().optional() }).parse(req.body);
    return withdrawNotice(tx, actor, uuid(req), input);
  }),
);
agreementsRouter.post(
  "/:id/end",
  ...can("agreement.edit", true),
  tenantHandler((req, tx, actor) => endAgreement(tx, actor, uuid(req), agreementEndSchema.parse(req.body))),
);
agreementsRouter.post(
  "/:id/cancel",
  ...can("agreement.void", true),
  tenantHandler((req, tx, actor) => cancelAgreement(tx, actor, uuid(req), agreementCancelSchema.parse(req.body))),
);

// recurring charges (P2-08)
agreementsRouter.post(
  "/:id/charges",
  ...can("agreement.edit", true),
  tenantHandler((req, tx, actor) => addCharge(tx, actor, uuid(req), chargeAddSchema.parse(req.body)), { status: 201 }),
);
agreementsRouter.post(
  "/:id/charges/:chargeId/end",
  ...can("agreement.edit", true),
  tenantHandler((req, tx, actor) => endCharge(tx, actor, uuid(req), uuid(req, "chargeId"), chargeEndSchema.parse(req.body).endDate)),
);

// security deposit (P2-09): RECEIVED = deposit.create, REFUNDED/FORFEITED = deposit.approve
agreementsRouter.get("/:id/deposit", ...can("deposit.view"), tenantHandler((req, tx, actor) => getDeposit(tx, actor, uuid(req))));
agreementsRouter.post(
  "/:id/deposit/transactions",
  requireTrustedOrigin,
  (req, res, next) => {
    const type = typeof req.body?.type === "string" ? req.body.type : "";
    return requireTenantPermission(type === "RECEIVED" ? "deposit.create" : "deposit.approve")(req, res, next);
  },
  tenantHandler((req, tx, actor) => recordDepositTxn(tx, actor, uuid(req), depositTxnSchema.parse(req.body)), { status: 201 }),
);

// ---------------- /api/v1/charge-types (ভাড়া, সার্ভিস চার্জ, গ্যাস… ধরন)
export const chargeTypesRouter = base();
const CODE_TAKEN = { code: "ERR_CHARGE_TYPE_CODE_TAKEN", detail: "A charge type with this code already exists." };

chargeTypesRouter.get("/", ...can("agreement.view"), tenantHandler((_req, tx, actor) => listChargeTypes(tx, actor)));
chargeTypesRouter.post(
  "/",
  ...can("settings.edit", true),
  tenantHandler((req, tx, actor) => createChargeType(tx, actor, chargeTypeCreateSchema.parse(req.body)), { status: 201, conflict: CODE_TAKEN }),
);
chargeTypesRouter.patch(
  "/:id",
  ...can("settings.edit", true),
  tenantHandler((req, tx, actor) => updateChargeType(tx, actor, uuid(req), chargeTypeUpdateSchema.parse(req.body))),
);
chargeTypesRouter.delete("/:id", ...can("settings.edit", true), tenantHandler((req, tx, actor) => deleteChargeType(tx, actor, uuid(req))));
