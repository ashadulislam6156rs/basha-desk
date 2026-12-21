import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import type { TenantActor } from "../../common/tenant-actor.js";
import { env } from "../../config/env.js";
import { blob } from "./documents.blobstore.js";
import { optimizeFile } from "./documents.optimize.js";

type Tx = Prisma.TransactionClient;

/** ফাইল সংরক্ষণের সর্বোচ্চ আকার ও অনুমোদিত ধরন — সব document এর জন্য এক জায়গায়। */
export const MAX_BYTES = env.UPLOAD_MAX_MB * 1024 * 1024;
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
  return blob.get(doc.storageKey);
}

export function fail(code: string, detail: string, status = 422): never {
  throw new AppError(status, code, status === 422 ? "Validation Error" : "Not Found", detail);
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

export async function removeStoredDocument(key: string) { await blob.remove(key); }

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
  const stored = await prepareUpload(input.mime, input.body);
  const id = randomUUID();
  const key = [actor.tenantId, input.folder, `${id}.${format.ext}`].join("/");
  await blob.put(key, stored, input.mime);
  try {
    const doc = await tx.document.create({
      data: { id, tenantId: actor.tenantId, storageKey: key, originalName: safeName(input.name), mimeType: input.mime, sizeBytes: BigInt(stored.byteLength), checksumSha256: createHash("sha256").update(stored).digest("hex"), uploadedById: actor.userId },
    });
    return { doc, cleanup: () => blob.remove(key) };
  } catch (error) {
    await blob.remove(key).catch(() => undefined);
    throw error;
  }
}

/** ছবি হলে অপ্টিমাইজ করে (ছোট/EXIF-মুক্ত); অন্য ফাইল যেমন আছে। নষ্ট ছবি → 422। */
export async function prepareUpload(mime: string, body: Buffer): Promise<Buffer> {
  try { return (await optimizeFile(mime, body)).body; }
  catch { fail("ERR_DOCUMENT_TYPE", "The image could not be processed. Upload a valid JPEG, PNG, or WebP image."); }
}

/** ফাইল আছে কিনা যাচাই করে storage key ফেরত দেয়; না থাকলে 404। ডাউনলোডে sendStoredFile() ব্যবহার করুন। */
export async function resolveStoredFile(doc: { storageKey: string }) {
  if (!(await blob.exists(doc.storageKey))) fail("ERR_DOCUMENT_NOT_FOUND", "Document file is unavailable.", 404);
  return doc.storageKey;
}

export const presentDocument = (d: { id: string; originalName: string; mimeType: string; sizeBytes: bigint; createdAt: Date }) => ({
  id: d.id, originalName: d.originalName, mimeType: d.mimeType, sizeBytes: d.sizeBytes.toString(), createdAt: d.createdAt,
});
