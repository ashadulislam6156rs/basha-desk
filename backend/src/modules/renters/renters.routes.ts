import express, { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { runInTenant, tenantHandler } from "../../common/tenant-handler.js";
import { AppError } from "../../common/app-error.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { createRenter, deleteRenter, getRenter, listRenters, revealRenterNid, updateRenter } from "./renters.service.js";
import { deleteRenterDocument, documentLimits, getRenterDocument, listRenterDocuments, removeStoredDocument, uploadRenterDocument } from "./renter-documents.service.js";
import { renterCreateSchema, renterListFilterSchema, renterUpdateSchema } from "./renters.validation.js";

// /api/v1/renters
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const PHONE_TAKEN = { code: "ERR_RENTER_PHONE_EXISTS", detail: "Another renter already uses this phone number." };
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);

export const rentersRouter = Router();
rentersRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
rentersRouter.use(resolveTenantContext, requireTenantSession);

rentersRouter.get(
  "/",
  ...can("renter.view"),
  tenantHandler(
    (req, tx, actor) =>
      listRenters(
        tx,
        actor,
        parseListQuery(req.query, ["fullName", "createdAt", "updatedAt"], "fullName", "asc"),
        renterListFilterSchema.parse(req.query),
      ),
    { raw: true },
  ),
);
rentersRouter.post(
  "/",
  ...can("renter.create", true),
  tenantHandler((req, tx, actor) => createRenter(tx, actor, renterCreateSchema.parse(req.body)), { status: 201, conflict: PHONE_TAKEN }),
);
rentersRouter.get("/:id", ...can("renter.view"), tenantHandler((req, tx, actor) => getRenter(tx, actor, id(req))));
rentersRouter.get("/:id/documents", ...can("renter.view"), tenantHandler((req, tx, actor) => listRenterDocuments(tx, actor, id(req))));
rentersRouter.post("/:id/documents", ...can("renter.edit", true), (req, res, next) => {
  express.raw({ type: "application/octet-stream", limit: documentLimits.maxBytes })(req, res, (error) => error ? next(error) : next());
}, tenantHandler((req, tx, actor) => {
  if (!Buffer.isBuffer(req.body)) throw new AppError(415, "ERR_DOCUMENT_BODY", "Unsupported Media Type", "Upload the file as application/octet-stream.");
  const name = String(req.get("x-document-name") ?? "document");
  const kind = String(req.get("x-document-kind") ?? "OTHER");
  return uploadRenterDocument(tx, actor, id(req), name, req.get("x-document-mime") ?? "", kind, req.body);
}, { status: 201 }));
rentersRouter.get("/:id/documents/:documentId/download", ...can("renter.view"), async (req, res, next) => {
  try {
    const file = await runInTenant(req, res, (tx, actor) => getRenterDocument(tx, actor, id(req), z.string().uuid().parse(req.params.documentId)));
    res.setHeader("Content-Type", file.document.mimeType);
    res.setHeader("Cache-Control", "private, no-store");
    // Storage root is `.data/...`; send() ignores dot-folders by default, so allow them.
    // filePath is already confined to the storage root by diskPath().
    res.download(file.filePath, file.document.originalName, { dotfiles: "allow" }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  } catch (error) { next(error); }
});
rentersRouter.delete("/:id/documents/:documentId", ...can("renter.edit", true), async (req, res, next) => {
  try {
    const key = await runInTenant(req, res, (tx, actor) => deleteRenterDocument(tx, actor, id(req), z.string().uuid().parse(req.params.documentId)));
    await removeStoredDocument(key);
    res.status(204).end();
  } catch (error) { next(error); }
});
rentersRouter.patch(
  "/:id",
  ...can("renter.edit", true),
  tenantHandler((req, tx, actor) => updateRenter(tx, actor, id(req), renterUpdateSchema.parse(req.body)), { conflict: PHONE_TAKEN }),
);
// পুরো NID: সম্পাদনার অধিকার লাগে (শুধু দেখার অধিকারে নয়) এবং প্রতিবার audit হয়।
// POST (GET নয়) যাতে browser/proxy cache বা history তে না থাকে।
rentersRouter.post("/:id/nid", ...can("renter.edit", true), tenantHandler((req, tx, actor) => revealRenterNid(tx, actor, id(req))));
rentersRouter.delete("/:id", ...can("renter.delete", true), tenantHandler((req, tx, actor) => deleteRenter(tx, actor, id(req))));
