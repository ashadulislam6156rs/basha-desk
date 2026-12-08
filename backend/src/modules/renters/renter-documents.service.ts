import { createHash, randomUUID } from "node:crypto";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import type { TenantActor } from "../../common/tenant-actor.js";
import { ALLOWED, MAX_BYTES, diskPath, fail, matchesMagic, removeStoredDocument, safeName } from "../documents/documents.storage.js";
import type { Prisma } from "@prisma/client";
import { findScopedRenter } from "./renters.service.js";

type Tx = Prisma.TransactionClient;
export async function listRenterDocuments(tx: Tx, actor: TenantActor, renterId: string) {
  await findScopedRenter(tx, actor, renterId);
  const rows = await tx.renterDocument.findMany({
    where: { tenantId: actor.tenantId, renterId, document: { deletedAt: null } },
    orderBy: { createdAt: "desc" },
    select: { id: true, kind: true, createdAt: true, document: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true } } },
  });
  return rows.map((row) => ({ ...row, document: { ...row.document, sizeBytes: row.document.sizeBytes.toString() } }));
}

export async function uploadRenterDocument(tx: Tx, actor: TenantActor, renterId: string, name: string, mime: string, kind: string, body: Buffer) {
  await findScopedRenter(tx, actor, renterId);
  const format = ALLOWED[mime as keyof typeof ALLOWED];
  if (!format || !matchesMagic(mime, body)) fail("ERR_DOCUMENT_TYPE", "Only valid PDF, JPEG, PNG, or WebP files are allowed.");
  if (body.byteLength === 0 || body.byteLength > MAX_BYTES) fail("ERR_DOCUMENT_SIZE", "Document must be between 1 byte and 10 MB.");
  const docKind = ["NID_FRONT", "NID_BACK", "PHOTO", "AGREEMENT_SCAN", "OTHER"].includes(kind) ? kind as "NID_FRONT" | "NID_BACK" | "PHOTO" | "AGREEMENT_SCAN" | "OTHER" : null;
  if (!docKind) fail("ERR_DOCUMENT_KIND", "Select a valid document type.");
  const id = randomUUID();
  const key = path.join(actor.tenantId, "renters", renterId, `${id}.${format.ext}`);
  const target = diskPath(key);
  await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  await writeFile(target, body, { flag: "wx", mode: 0o600 });
  try {
    const doc = await tx.document.create({ data: {
      id, tenantId: actor.tenantId, storageKey: key, originalName: safeName(name), mimeType: mime,
      sizeBytes: BigInt(body.byteLength), checksumSha256: createHash("sha256").update(body).digest("hex"), uploadedById: actor.userId,
    } });
    const link = await tx.renterDocument.create({ data: { tenantId: actor.tenantId, renterId, documentId: doc.id, kind: docKind } });
    await writeAudit(tx, actor, "renter.document.upload", "renter_document", link.id, { after: { kind: docKind, mimeType: mime, sizeBytes: body.byteLength } });
    return { id: link.id, kind: link.kind, createdAt: link.createdAt, document: { id: doc.id, originalName: doc.originalName, mimeType: doc.mimeType, sizeBytes: doc.sizeBytes.toString(), createdAt: doc.createdAt } };
  } catch (error) {
    await rm(target, { force: true });
    throw error;
  }
}

export async function getRenterDocument(tx: Tx, actor: TenantActor, renterId: string, linkId: string) {
  await findScopedRenter(tx, actor, renterId);
  const row = await tx.renterDocument.findFirst({
    where: { id: linkId, tenantId: actor.tenantId, renterId, document: { deletedAt: null } },
    select: { id: true, kind: true, document: { select: { id: true, storageKey: true, originalName: true, mimeType: true } } },
  });
  if (!row) fail("ERR_DOCUMENT_NOT_FOUND", "Document not found.", 404);
  const filePath = diskPath(row.document.storageKey);
  try { await stat(filePath); } catch { fail("ERR_DOCUMENT_NOT_FOUND", "Document file is unavailable.", 404); }
  return { ...row, filePath };
}

export async function deleteRenterDocument(tx: Tx, actor: TenantActor, renterId: string, linkId: string) {
  await findScopedRenter(tx, actor, renterId);
  const row = await tx.renterDocument.findFirst({ where: { id: linkId, tenantId: actor.tenantId, renterId }, include: { document: true } });
  if (!row) fail("ERR_DOCUMENT_NOT_FOUND", "Document not found.", 404);
  await tx.renterDocument.delete({ where: { id: row.id } });
  await tx.document.update({ where: { id: row.documentId }, data: { deletedAt: new Date() } });
  await writeAudit(tx, actor, "renter.document.delete", "renter_document", row.id, { before: { kind: row.kind, name: row.document.originalName } });
  return row.document.storageKey;
}

export const documentLimits = { maxBytes: MAX_BYTES, mimeTypes: Object.keys(ALLOWED) };
export { removeStoredDocument };
