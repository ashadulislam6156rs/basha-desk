import { Router, type Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { AppError } from "../../common/app-error.js";
import { tenantHandler } from "../../common/tenant-handler.js";
import { resolveTenantContext } from "../../middleware/tenant-context.js";
import { requireTenantPermission, requireTenantSession, requireTrustedOrigin } from "../auth/auth.middleware.js";
import { downloadHandler, rawFileBody, uploadedFile } from "../documents/documents.http.js";
import { commitImport, getImport, getImportErrorReport, getImportFile, listImports, templateFor, uploadImport, type ImportKind } from "./imports.service.js";

// /api/v1/imports — import.view / import.create (+ plan feature data_import)
// ধাপ: ১) POST /imports (CSV upload → যাচাই)  ২) ভুল দেখে ঠিক করা/errors ডাউনলোড  ৩) POST /imports/:id/commit
const id = (request: Request) => z.string().uuid().parse(request.params.id);
const can = (code: string, write = false) => (write ? [requireTenantPermission(code), requireTrustedOrigin] : [requireTenantPermission(code)]);
const kindSchema = z.enum(["RENTERS", "PROPERTIES_SPACES"]);

export const importsRouter = Router();
importsRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
importsRouter.use(resolveTenantContext, requireTenantSession);

importsRouter.get("/templates/:kind", ...can("import.view"), (req, res, next) => {
  try {
    const kind: ImportKind = kindSchema.parse(String(req.params.kind).toUpperCase());
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${kind.toLowerCase()}-template.csv"`);
    res.send(templateFor(kind));
  } catch (error) { next(error); }
});

importsRouter.get("/", ...can("import.view"), tenantHandler((req, tx, actor) => listImports(tx, actor, parseListQuery(req.query, ["createdAt"], "createdAt")), { raw: true }));
// body: application/octet-stream (CSV, UTF-8, ≤২MB); header: x-import-kind, x-document-name
importsRouter.post("/", ...can("import.create", true), rawFileBody, tenantHandler((req, tx, actor) => {
  const file = uploadedFile(req);
  if (file.mime && file.mime !== "text/csv") throw new AppError(415, "ERR_IMPORT_TYPE", "Unsupported Media Type", "Only CSV files are supported.");
  return uploadImport(tx, actor, String(req.get("x-import-kind") ?? "").toUpperCase(), file);
}, { status: 201 }));
importsRouter.get("/:id", ...can("import.view"), tenantHandler((req, tx, actor) => getImport(tx, actor, id(req))));
importsRouter.post("/:id/commit", ...can("import.create", true), tenantHandler((req, tx, actor) => commitImport(tx, actor, id(req), { skipInvalid: z.object({ skipInvalid: z.boolean().default(false) }).parse(req.body ?? {}).skipInvalid })));
importsRouter.get("/:id/errors", ...can("import.view"), downloadHandler((req, tx, actor) => getImportErrorReport(tx, actor, id(req))));
importsRouter.get("/:id/file", ...can("import.view"), downloadHandler((req, tx, actor) => getImportFile(tx, actor, id(req))));
