import express, { type RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { pipeline } from "node:stream/promises";
import type { Response } from "express";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { blob } from "../documents/documents.blobstore.js";
import { optimizeAvatar } from "../documents/documents.optimize.js";
import { matchesMagic } from "../documents/documents.storage.js";

export const AVATAR_MAX_BYTES = 3 * 1024 * 1024;

/** নতুন পাসওয়ার্ডের নিয়ম: ≥১০ অক্ষর, অন্তত একটি অক্ষর ও একটি সংখ্যা; bcrypt সীমা ৭২ বাইট। */
export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    newPassword: z
      .string()
      .min(10, "Use at least 10 characters.")
      .max(72)
      .regex(/[A-Za-z]/, "Include at least one letter.")
      .regex(/\d/, "Include at least one number."),
  })
  .refine((v) => v.currentPassword !== v.newPassword, { message: "New password must be different from the current one.", path: ["newPassword"] })
  .refine((v) => Buffer.byteLength(v.newPassword, "utf8") <= 72, { message: "Password must be at most 72 UTF-8 bytes.", path: ["newPassword"] });

/** application/octet-stream ছবির body (≤৩MB)। */
export const avatarBody: RequestHandler = (req, res, next) => {
  express.raw({ type: "application/octet-stream", limit: AVATAR_MAX_BYTES })(req, res, (error) => (error ? next(error) : next()));
};

/** আপলোড করা ছবি যাচাই + বর্গ WebP বানিয়ে blob এ রাখে; নতুন key ফেরত দেয়। */
export async function storeAvatar(prefix: string, body: unknown): Promise<string> {
  if (!Buffer.isBuffer(body) || body.byteLength === 0) throw new AppError(415, "ERR_AVATAR_BODY", "Unsupported Media Type", "Upload the image as application/octet-stream.");
  const valid = ["image/jpeg", "image/png", "image/webp"].some((mime) => matchesMagic(mime, body));
  if (!valid) throw new AppError(422, "ERR_AVATAR_TYPE", "Validation Error", "Use a valid JPEG, PNG, or WebP image.");
  let webp: Buffer;
  try { webp = await optimizeAvatar(body); }
  catch { throw new AppError(422, "ERR_AVATAR_TYPE", "Validation Error", "The image could not be processed."); }
  const key = `${prefix}/${randomUUID()}.webp`;
  await blob.put(key, webp, "image/webp");
  return key;
}

export const removeAvatarQuietly = (key: string | null | undefined) => (key ? blob.remove(key).catch(() => undefined) : Promise.resolve());

/** avatar ফাইল stream করে পাঠায় (private cache)। ছবি না থাকলে 404। */
export async function sendAvatar(res: Response, key: string | null | undefined) {
  if (!key || !(await blob.exists(key))) throw new AppError(404, "ERR_AVATAR_NOT_FOUND", "Not Found", "No profile photo.");
  res.setHeader("Content-Type", "image/webp");
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.setHeader("X-Content-Type-Options", "nosniff");
  await pipeline(await blob.stream(key), res);
}

/** key এর শেষ অংশ (uuid) — ফ্রন্টএন্ডে cache-bust এর জন্য; key নিজে প্রকাশ হয় না। */
export const avatarVersion = (key: string | null | undefined) => (key ? key.split("/").pop()!.replace(/\.webp$/, "") : null);
