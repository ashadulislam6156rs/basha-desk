import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import type { Readable } from "node:stream";
import { env } from "../../config/env.js";

/**
 * Blob store: ফাইলের আসল bytes কোথায় থাকবে। দুটো driver:
 *  - local: .data/documents (ডেভ/টেস্ট; ডিফল্ট)
 *  - s3:    S3-compatible (Neon Object Storage, R2, MinIO, AWS S3)
 * key সবসময় `/` দিয়ে (OS-নিরপেক্ষ), DB এর documents.storage_key এ যা লেখা থাকে।
 */
export interface BlobStore {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  stream(key: string): Promise<Readable>;
  exists(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}

const normalize = (key: string) => key.split(path.sep).join("/");

function localRoot() { return path.resolve(process.cwd(), env.DOCUMENT_STORAGE_DIR); }

/** key কে storage root এর ভেতরে আটকায় (path traversal রোধ)। */
export function localPath(key: string) {
  const full = path.resolve(localRoot(), key);
  if (!full.startsWith(`${localRoot()}${path.sep}`)) throw new Error("Invalid storage key.");
  return full;
}

const localStore: BlobStore = {
  async put(key, body) {
    const target = localPath(key);
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(target, body, { flag: "wx", mode: 0o600 });
  },
  get: (key) => readFile(localPath(key)),
  async stream(key) { return createReadStream(localPath(key)); },
  async exists(key) { try { await stat(localPath(key)); return true; } catch { return false; } },
  remove: (key) => rm(localPath(key), { force: true }),
};

function createS3Store(): BlobStore {
  const { STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY } = env;
  if (!STORAGE_ENDPOINT || !STORAGE_BUCKET || !STORAGE_ACCESS_KEY_ID || !STORAGE_SECRET_ACCESS_KEY) {
    throw new Error("STORAGE_DRIVER=s3 requires STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY_ID and STORAGE_SECRET_ACCESS_KEY.");
  }
  const client = new S3Client({
    endpoint: STORAGE_ENDPOINT,
    region: env.STORAGE_REGION,
    forcePathStyle: env.STORAGE_FORCE_PATH_STYLE,
    credentials: { accessKeyId: STORAGE_ACCESS_KEY_ID, secretAccessKey: STORAGE_SECRET_ACCESS_KEY },
    // Neon 503 SlowDown দিলে SDK নিজেই backoff সহ retry করে
    maxAttempts: 4,
  });
  const Bucket = STORAGE_BUCKET;
  return {
    async put(key, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType, ContentLength: body.byteLength }));
    },
    async get(key) {
      const res = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      return Buffer.from(await res.Body!.transformToByteArray());
    },
    async stream(key) {
      const res = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      return res.Body as Readable;
    },
    async exists(key) {
      try { await client.send(new HeadObjectCommand({ Bucket, Key: key })); return true; }
      catch (error) {
        const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
        if (status === 404) return false;
        throw error;
      }
    },
    async remove(key) { await client.send(new DeleteObjectCommand({ Bucket, Key: key })); },
  };
}

let instance: BlobStore | undefined;
const store = () => (instance ??= env.STORAGE_DRIVER === "s3" ? createS3Store() : localStore);

export const blob = {
  put: (key: string, body: Buffer, contentType: string) => store().put(normalize(key), body, contentType),
  get: (key: string) => store().get(normalize(key)),
  stream: (key: string) => store().stream(normalize(key)),
  exists: (key: string) => store().exists(normalize(key)),
  remove: (key: string) => store().remove(normalize(key)),
};

/** ওয়েবসাইটের public ছবির key — tenant এর private ফাইল থেকে আলাদা prefix (`public/`)। filename কেবল uuid.ext হতে হবে। */
export const publicAssetKey = (filename: string) => `public/site-assets/${filename}`;
