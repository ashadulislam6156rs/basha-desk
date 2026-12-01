// Renter NID: application-level AES-256-GCM (TRD S-31, NFR-011)।
//
// Ciphertext ফরম্যাট (bytea):  [ver=1][keyId][iv 12B][tag 16B][ciphertext]
//  - keyId লেখা থাকে, তাই key ঘোরানো যায়: নতুন key = NID_ENCRYPTION_KEY (+ID বাড়ান),
//    পুরনো key NID_ENCRYPTION_PREVIOUS_KEYS এ; `npm run job -- rotate-nid-keys` সব নতুন key তে লেখে।
//  - AAD = tenant id: এক tenant এর ciphertext অন্য tenant এর সারিতে কপি করলে খোলা যায় না।
// প্লেইনটেক্সট NID কখনো লগ/audit/API তালিকায় যায় না; শুধু শেষ ৪ সংখ্যা (nid_last4)।
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { AppError } from "../common/app-error.js";
import { env } from "../config/env.js";

const VERSION = 1;
const IV_LEN = 12;
const TAG_LEN = 16;
const HEADER = 2 + IV_LEN + TAG_LEN;

type Keyring = { currentId: number; keys: Map<number, Buffer> };

function keyringFromEnv(): Keyring | null {
  if (!env.NID_ENCRYPTION_KEY) return null;
  const keys = new Map<number, Buffer>();
  for (const [id, hex] of env.NID_ENCRYPTION_PREVIOUS_KEYS) keys.set(id, Buffer.from(hex, "hex"));
  keys.set(env.NID_ENCRYPTION_KEY_ID, Buffer.from(env.NID_ENCRYPTION_KEY, "hex"));
  return { currentId: env.NID_ENCRYPTION_KEY_ID, keys };
}

let keyring: Keyring | null | undefined;
const ring = () => (keyring === undefined ? (keyring = keyringFromEnv()) : keyring);

/** শুধু test এর জন্য: নির্দিষ্ট keyring বসানো (null = env থেকে আবার পড়ো)। */
export function setNidKeyringForTests(next: { currentId: number; keys: Record<number, string> } | null) {
  keyring = next
    ? { currentId: next.currentId, keys: new Map(Object.entries(next.keys).map(([id, hex]) => [Number(id), Buffer.from(hex, "hex")])) }
    : undefined;
}

function unavailable(): never {
  throw new AppError(503, "ERR_NID_ENCRYPTION_UNAVAILABLE", "Service Unavailable", "NID storage is not configured on this server.");
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * বাংলাদেশি NID: স্মার্ট কার্ড ১০ সংখ্যা, পুরনো ১৩ বা ১৭ সংখ্যা। বাংলা অঙ্ক, স্পেস ও '-' চলে।
 * অবৈধ হলে null।
 */
export function normalizeNid(raw: string): string | null {
  const ascii = raw.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d))).replace(/[\s-]/g, "");
  return /^(\d{10}|\d{13}|\d{17})$/.test(ascii) ? ascii : null;
}

export function encryptNid(nid: string, tenantId: string): Buffer {
  const r = ring() ?? unavailable();
  const key = r.keys.get(r.currentId) ?? unavailable();
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(tenantId, "utf8"));
  const ct = Buffer.concat([cipher.update(nid, "utf8"), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION, r.currentId]), iv, cipher.getAuthTag(), ct]);
}

export function decryptNid(blob: Uint8Array, tenantId: string): string {
  const buf = Buffer.from(blob);
  if (buf.length <= HEADER || buf[0] !== VERSION) {
    throw new AppError(500, "ERR_NID_CORRUPT", "Internal Server Error", "Stored NID is unreadable.");
  }
  const r = ring() ?? unavailable();
  const key = r.keys.get(buf[1]);
  if (!key) {
    throw new AppError(500, "ERR_NID_KEY_MISSING", "Internal Server Error", `NID key #${buf[1]} is not configured.`);
  }
  const decipher = createDecipheriv("aes-256-gcm", key, buf.subarray(2, 2 + IV_LEN));
  decipher.setAAD(Buffer.from(tenantId, "utf8"));
  decipher.setAuthTag(buf.subarray(2 + IV_LEN, HEADER));
  try {
    return Buffer.concat([decipher.update(buf.subarray(HEADER)), decipher.final()]).toString("utf8");
  } catch {
    throw new AppError(500, "ERR_NID_CORRUPT", "Internal Server Error", "Stored NID failed integrity check.");
  }
}

/** এই ciphertext কি পুরনো key তে? (rotation job এর জন্য) */
export function nidKeyId(blob: Uint8Array) {
  return Buffer.from(blob)[1];
}

export function currentNidKeyId() {
  return (ring() ?? unavailable()).currentId;
}
