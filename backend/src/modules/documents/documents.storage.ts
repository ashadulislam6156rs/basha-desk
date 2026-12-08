import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import type { TenantActor } from "../../common/tenant-actor.js";
import { env } from "../../config/env.js";

type Tx = Prisma.TransactionClient;

/** ফাইল সংরক্ষণের সর্বোচ্চ আকার ও অনুমোদিত ধরন — সব document এর জন্য এক জায়গায়। */
export const MAX_BYTES = 10 * 1024 * 1024;
export const ALLOWED = {
  "application/pdf": { ext: "pdf", kind: "PDF" },
  "image/jpeg": { ext: "jpg", kind: "JPEG" },
  "image/png": { ext: "png", kind: "PNG" },
  "image/webp": { ext: "webp", kind: "WEBP" },
} as const;

export const CSV_MAX_BYTES = 2 * 1024 * 1024;

function isUtf8Text(bytes: Uint8Array) {
  if (bytes.subarray(0, 4096).includes(0)) return false;
  try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); return true; } catch { return false; }
}

/** সংরক্ষিত ফাইলের বিষয়বস্তু (import commit এ আবার পড়তে)। */
export async function readStoredFile(doc: { storageKey: string }) {
  return readFile(diskPath(doc.storageKey));
}

export function fail(code: string, detail: string, status = 422): never {
  throw new AppError(status, code, status === 422 ? "Validation Error" : "Not Found", detail);
}

function root() { return path.resolve(process.cwd(), env.DOCUMENT_STORAGE_DIR); }

/** storageKey কে storage root এর ভেতরে আটকায় (path traversal রোধ)। */
export function diskPath(key: string) {
  const full = path.resolve(root(), key);
  if (!full.startsWith(`${root()}${path.sep}`)) fail("ERR_DOCUMENT_NOT_FOUND", "Document not found.", 404);
  return full;
}

export function safeName(name: string) {
  let decoded = name;
  try { decoded = decodeURIComponent(name); } catch { /* keep the original safe fallback */ }
  const base = path.basename(decoded.replace(/[\/]/g, "_")).replace(/[\r\n\x00]/g, "").slice(0, 180).trim();
  return base || "document";
}

export function matchesMagic(mime: string, bytes: Uint8Array) {
  if (mime === "application/pdf") return bytes.length >= 5 && Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-";
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return Buffer.from(bytes.subarray(0, 8)).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === "image/webp") return bytes.length >= 12 && Buffer.from(bytes.subarray(0, 4)).toString("ascii") === "RIFF" && Buffer.from(bytes.subarray(8, 12)).toString("ascii") === "WEBP";
  return false;
}

export async function removeStoredDocument(key: string) { await rm(diskPath(key), { force: true }); }

/**
 * ফাইল যাচাই করে disk এ লেখে ও Document row বানায়। DB লেখা ব্যর্থ হলে ফাইল মুছে দেয়,
 * কিন্তু পরে transaction rollback হলে (caller ব্যর্থ) ফাইল পড়ে থাকতে পারে — `cleanup()` ডাকুন।
 */
export async function storeDocument(tx: Tx, actor: TenantActor, input: { folder: string; name: string; mime: string; body: Buffer; csv?: boolean }) {
  // csv: শুধু import এর জন্য — UTF-8 টেক্সট, ≤২MB
  const format = input.csv && input.mime === "text/csv" ? ({ ext: "csv", kind: "CSV" } as const) : ALLOWED[input.mime as keyof typeof ALLOWED];
  const valid = input.csv && input.mime === "text/csv" ? isUtf8Text(input.body) : !!format && matchesMagic(input.mime, input.body);
  if (!format || !valid) fail("ERR_DOCUMENT_TYPE", input.csv ? "Upload a UTF-8 CSV file." : "Only valid PDF, JPEG, PNG, or WebP files are allowed.");
  const limit = input.csv ? CSV_MAX_BYTES : MAX_BYTES;
  if (input.body.byteLength === 0 || input.body.byteLength > limit) fail("ERR_DOCUMENT_SIZE", `Document must be between 1 byte and ${limit / 1024 / 1024} MB.`);
  const id = randomUUID();
  const key = path.join(actor.tenantId, input.folder, `${id}.${format.ext}`);
  const target = diskPath(key);
  await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  await writeFile(target, input.body, { flag: "wx", mode: 0o600 });
  try {
    const doc = await tx.document.create({
      data: { id, tenantId: actor.tenantId, storageKey: key, originalName: safeName(input.name), mimeType: input.mime, sizeBytes: BigInt(input.body.byteLength), checksumSha256: createHash("sha256").update(input.body).digest("hex"), uploadedById: actor.userId },
    });
    return { doc, cleanup: () => rm(target, { force: true }) };
  } catch (error) {
    await rm(target, { force: true });
    throw error;
  }
}

/** ডাউনলোডের জন্য ফাইলের পথ; ফাইল না থাকলে 404। */
export async function resolveStoredFile(doc: { storageKey: string }) {
  const filePath = diskPath(doc.storageKey);
  try { await stat(filePath); } catch { fail("ERR_DOCUMENT_NOT_FOUND", "Document file is unavailable.", 404); }
  return filePath;
}

export const presentDocument = (d: { id: string; originalName: string; mimeType: string; sizeBytes: bigint; createdAt: Date }) => ({
  id: d.id, originalName: d.originalName, mimeType: d.mimeType, sizeBytes: d.sizeBytes.toString(), createdAt: d.createdAt,
});
