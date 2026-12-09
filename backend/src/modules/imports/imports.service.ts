import type { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { paginationMeta, type ListQuery } from "../../common/list-query.js";
import { canAccessProperty, type TenantActor } from "../../common/tenant-actor.js";
import { presentDocument, readStoredFile, removeStoredDocument, resolveStoredFile, storeDocument } from "../documents/documents.storage.js";
import { assertFeature, assertWithinLimit, countTenantUsage } from "../platform-billing/entitlement.service.js";
import { createRenter } from "../renters/renters.service.js";
import { renterCreateSchema, type RenterCreateInput } from "../renters/renters.validation.js";
import { createSpace } from "../spaces/spaces.service.js";
import { spaceCreateSchema, type SpaceCreateInput } from "../spaces/spaces.validation.js";
import { parseCsv, toCsvText } from "./imports.csv.js";

type Tx = Prisma.TransactionClient;
export type ImportKind = "RENTERS" | "PROPERTIES_SPACES";

export const ROW_LIMIT = 2000;
const ERROR_SHOWN = 100;

type Spec = { required: string[]; optional: string[]; sample: string[][] };
const SPECS: Record<ImportKind, Spec> = {
  RENTERS: {
    required: ["full_name", "phone"],
    optional: ["email", "address", "occupation", "emergency_name", "emergency_phone", "notes"],
    sample: [["Rahim Uddin", "01712345678", "rahim@example.com", "Dhaka", "Business", "Karim", "01812345678", ""]],
  },
  // বিদ্যমান property তে space যোগ (property নাম মিলিয়ে); property আগে তৈরি থাকতে হবে
  PROPERTIES_SPACES: {
    required: ["property_name", "space_code", "type"],
    optional: ["area_sqft", "default_rent", "default_service_charge"],
    sample: [["Green Tower", "A-101", "FLAT", "1200", "15000", "1500"]],
  },
};

export type RowError = { row: number; column?: string; message: string };
type Record_ = { row: number; data: Record<string, string> };

function readRecords(kind: ImportKind, buffer: Buffer): Record_[] {
  const table = parseCsv(buffer.toString("utf8"));
  if (table.length < 2) throw new AppError(422, "ERR_IMPORT_EMPTY", "Validation Error", "The file needs a header row and at least one data row.");
  const header = table[0]!.map((h) => h.trim().toLowerCase());
  const spec = SPECS[kind];
  const missing = spec.required.filter((c) => !header.includes(c));
  if (missing.length) throw new AppError(422, "ERR_IMPORT_HEADER", "Validation Error", `Missing column(s): ${missing.join(", ")}. Download the template for the right headers.`);
  if (table.length - 1 > ROW_LIMIT) throw new AppError(422, "ERR_IMPORT_TOO_MANY_ROWS", "Validation Error", `At most ${ROW_LIMIT} rows can be imported at once.`);
  return table.slice(1).map((cells, i) => ({ row: i + 2, data: Object.fromEntries(header.map((h, c) => [h, (cells[c] ?? "").trim()])) }));
}

const zodMessages = (error: { issues: { path: PropertyKey[]; message: string }[] }): RowError[] =>
  error.issues.map((i) => ({ row: 0, column: String(i.path[0] ?? ""), message: i.message }));
const blank = (v: string | undefined) => (v === undefined || v === "" ? undefined : v);

// ------------------------------------------------------------------ validation (dry run)

type Validated<T> = { valid: { row: number; value: T }[]; errors: RowError[] };

async function validateRenters(tx: Tx, actor: TenantActor, records: Record_[]): Promise<Validated<RenterCreateInput>> {
  const out: Validated<RenterCreateInput> = { valid: [], errors: [] };
  const parsed: { row: number; value: RenterCreateInput }[] = [];
  for (const r of records) {
    const result = renterCreateSchema.safeParse({
      fullName: r.data.full_name, phone: r.data.phone, email: r.data.email, addressPermanent: r.data.address, occupation: r.data.occupation,
      emergencyName: r.data.emergency_name, emergencyPhone: r.data.emergency_phone, notes: r.data.notes,
    });
    if (result.success) parsed.push({ row: r.row, value: result.data });
    else out.errors.push(...zodMessages(result.error).map((e) => ({ ...e, row: r.row })));
  }
  const existing = new Set((await tx.renter.findMany({ where: { tenantId: actor.tenantId, deletedAt: null, phone: { in: parsed.map((p) => p.value.phone) } }, select: { phone: true } })).map((x) => x.phone));
  const seen = new Set<string>();
  for (const p of parsed) {
    if (existing.has(p.value.phone)) out.errors.push({ row: p.row, column: "phone", message: "A renter with this phone already exists." });
    else if (seen.has(p.value.phone)) out.errors.push({ row: p.row, column: "phone", message: "This phone appears more than once in the file." });
    else { seen.add(p.value.phone); out.valid.push(p); }
  }
  return out;
}

async function validateSpaces(tx: Tx, actor: TenantActor, records: Record_[]): Promise<Validated<SpaceCreateInput>> {
  const out: Validated<SpaceCreateInput> = { valid: [], errors: [] };
  const properties = await tx.property.findMany({ where: { tenantId: actor.tenantId, deletedAt: null }, select: { id: true, name: true, isArchived: true } });
  const byName = new Map(properties.map((p) => [p.name.trim().toLowerCase(), p]));
  const parsed: { row: number; value: SpaceCreateInput }[] = [];
  for (const r of records) {
    const property = byName.get((r.data.property_name ?? "").trim().toLowerCase());
    if (!property) { out.errors.push({ row: r.row, column: "property_name", message: "No property with this name. Create the property first." }); continue; }
    if (!canAccessProperty(actor.scope, property.id)) { out.errors.push({ row: r.row, column: "property_name", message: "You do not have access to this property." }); continue; }
    if (property.isArchived) { out.errors.push({ row: r.row, column: "property_name", message: "This property is archived." }); continue; }
    const result = spaceCreateSchema.safeParse({
      propertyId: property.id, code: r.data.space_code, type: (r.data.type ?? "").toUpperCase(),
      areaSqft: blank(r.data.area_sqft), defaultRent: blank(r.data.default_rent), defaultServiceCharge: blank(r.data.default_service_charge),
    });
    if (result.success) parsed.push({ row: r.row, value: result.data });
    else out.errors.push(...zodMessages(result.error).map((e) => ({ ...e, row: r.row, column: e.column === "code" ? "space_code" : e.column === "areaSqft" ? "area_sqft" : e.column })));
  }
  const existing = new Set((await tx.space.findMany({ where: { tenantId: actor.tenantId, propertyId: { in: [...new Set(parsed.map((p) => p.value.propertyId))] }, code: { in: parsed.map((p) => p.value.code) } }, select: { propertyId: true, code: true } })).map((s) => `${s.propertyId}|${s.code.toLowerCase()}`));
  const seen = new Set<string>();
  for (const p of parsed) {
    const key = `${p.value.propertyId}|${p.value.code.toLowerCase()}`;
    if (existing.has(key)) out.errors.push({ row: p.row, column: "space_code", message: "This space code already exists in the property." });
    else if (seen.has(key)) out.errors.push({ row: p.row, column: "space_code", message: "This space code appears more than once for the property." });
    else { seen.add(key); out.valid.push(p); }
  }
  return out;
}

async function validate(tx: Tx, actor: TenantActor, kind: ImportKind, buffer: Buffer) {
  const records = readRecords(kind, buffer);
  const result = kind === "RENTERS" ? await validateRenters(tx, actor, records) : await validateSpaces(tx, actor, records);
  result.errors.sort((a, b) => a.row - b.row);
  return { total: records.length, ...result };
}

// ------------------------------------------------------------------ jobs

const jobSelect = {
  id: true, kind: true, status: true, totalRows: true, validRows: true, importedRows: true, errorReportDocumentId: true, createdAt: true, updatedAt: true,
  fileDocument: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.ImportJobSelect;
type JobRow = Prisma.ImportJobGetPayload<{ select: typeof jobSelect }>;
const present = ({ errorReportDocumentId, fileDocument, ...j }: JobRow) => ({ ...j, file: presentDocument(fileDocument), errorRows: j.totalRows - j.validRows, hasErrorReport: errorReportDocumentId !== null });

export const templateFor = (kind: ImportKind) => toCsvText([...SPECS[kind].required, ...SPECS[kind].optional], SPECS[kind].sample);

export async function listImports(tx: Tx, actor: TenantActor, query: ListQuery) {
  const where = { tenantId: actor.tenantId };
  const [total, rows] = await Promise.all([tx.importJob.count({ where }), tx.importJob.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take, select: jobSelect })]);
  return { items: rows.map(present), meta: paginationMeta(query.page, query.pageSize, total) };
}

async function findJob(tx: Tx, actor: TenantActor, id: string) {
  const job = await tx.importJob.findFirst({ where: { id, tenantId: actor.tenantId }, select: jobSelect });
  if (!job) throw new AppError(404, "ERR_IMPORT_NOT_FOUND", "Not Found", "Import not found.");
  return job;
}
export async function getImport(tx: Tx, actor: TenantActor, id: string) {
  return present(await findJob(tx, actor, id));
}

function errorReportCsv(errors: RowError[]) {
  return toCsvText(["row", "column", "message"], errors.map((e) => [e.row, e.column ?? "", e.message]));
}

/** ফাইল নিয়ে যাচাই (dry-run); কিছু লেখা হয় না — commit এ আসল import। */
export async function uploadImport(tx: Tx, actor: TenantActor, kindValue: string, file: { name: string; body: Buffer }) {
  if (kindValue !== "RENTERS" && kindValue !== "PROPERTIES_SPACES") throw new AppError(422, "ERR_IMPORT_KIND", "Validation Error", "Choose a valid import type.");
  const kind: ImportKind = kindValue;
  await assertFeature(tx, actor.tenantId, "data_import");
  const result = await validate(tx, actor, kind, file.body);
  const { doc } = await storeDocument(tx, actor, { folder: "imports", name: file.name, mime: "text/csv", body: file.body, csv: true });
  let errorDocId: string | null = null;
  if (result.errors.length) {
    const report = await storeDocument(tx, actor, { folder: "imports", name: `errors-${doc.originalName}`, mime: "text/csv", body: Buffer.from(errorReportCsv(result.errors), "utf8"), csv: true });
    errorDocId = report.doc.id;
  }
  const job = await tx.importJob.create({
    data: { tenantId: actor.tenantId, kind, status: "VALIDATED", fileDocumentId: doc.id, totalRows: result.total, validRows: result.valid.length, errorReportDocumentId: errorDocId, createdById: actor.userId },
    select: { id: true },
  });
  await writeAudit(tx, actor, "import.upload", "import_job", job.id, { after: { kind, total: result.total, valid: result.valid.length, errors: result.errors.length } });
  return { ...present(await findJob(tx, actor, job.id)), errors: result.errors.slice(0, ERROR_SHOWN), errorsTruncated: result.errors.length > ERROR_SHOWN };
}

/** যাচাই-হওয়া সারিগুলো আসলে তৈরি। ভুল সারি থাকলে `skipInvalid` ছাড়া থামে। সব এক transaction এ। */
export async function commitImport(tx: Tx, actor: TenantActor, id: string, opts: { skipInvalid: boolean }) {
  const job = await findJob(tx, actor, id);
  if (job.status !== "VALIDATED") throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", `A ${job.status} import cannot be committed.`);
  await assertFeature(tx, actor.tenantId, "data_import");
  const claimed = await tx.importJob.updateMany({ where: { id, tenantId: actor.tenantId, status: "VALIDATED" }, data: { status: "IMPORTING" } });
  if (claimed.count !== 1) throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "This import is already being processed.");

  const stored = await tx.document.findFirstOrThrow({ where: { id: job.fileDocument.id, tenantId: actor.tenantId }, select: { storageKey: true } });
  const buffer = await readStoredFile(stored);
  const kind = job.kind as ImportKind;
  const result = await validate(tx, actor, kind, buffer); // তখন থেকে ডাটা বদলে থাকতে পারে — আবার যাচাই
  if (result.errors.length && !opts.skipInvalid) {
    throw new AppError(409, "ERR_IMPORT_HAS_ERRORS", "Conflict", `${result.errors.length} row(s) have errors. Fix the file and upload again, or commit with skipInvalid.`);
  }
  if (!result.valid.length) throw new AppError(422, "ERR_IMPORT_NOTHING_VALID", "Validation Error", "No valid rows to import.");

  if (kind === "RENTERS") {
    for (const r of result.valid as { value: RenterCreateInput }[]) await createRenter(tx, actor, r.value);
  } else {
    await assertWithinLimit(tx, actor.tenantId, "max_spaces", async () => (await countTenantUsage(tx, actor.tenantId)).max_spaces, result.valid.length);
    for (const r of result.valid as { value: SpaceCreateInput }[]) await createSpace(tx, actor, r.value, true);
  }
  await tx.importJob.update({ where: { id }, data: { status: "DONE", importedRows: result.valid.length, validRows: result.valid.length } });
  await writeAudit(tx, actor, "import.commit", "import_job", id, { after: { kind, imported: result.valid.length, skipped: result.errors.length } });
  return present(await findJob(tx, actor, id));
}

export async function getImportErrorReport(tx: Tx, actor: TenantActor, id: string) {
  await findJob(tx, actor, id);
  const row = await tx.importJob.findUniqueOrThrow({ where: { id }, select: { errorReportDocument: { select: { id: true, storageKey: true, originalName: true, mimeType: true, deletedAt: true } } } });
  const doc = row.errorReportDocument;
  if (!doc || doc.deletedAt) throw new AppError(404, "ERR_DOCUMENT_NOT_FOUND", "Not Found", "This import has no error report.");
  return { document: doc, storageKey: await resolveStoredFile(doc) };
}

export async function getImportFile(tx: Tx, actor: TenantActor, id: string) {
  const job = await findJob(tx, actor, id);
  const doc = await tx.document.findFirstOrThrow({ where: { id: job.fileDocument.id, tenantId: actor.tenantId }, select: { id: true, storageKey: true, originalName: true, mimeType: true } });
  return { document: doc, storageKey: await resolveStoredFile(doc) };
}

export { removeStoredDocument };
