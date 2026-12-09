import express, { Router, type Request, type Response } from "express";
import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { parseListQuery, paginationMeta } from "../../common/list-query.js";
import { prisma } from "../../db/prisma.js";
import { blob, publicAssetKey } from "../documents/documents.blobstore.js";
import { optimizeFile } from "../documents/documents.optimize.js";
import { DEFAULT_WEBSITE_SETTINGS } from "../site-content/site-content.routes.js";
import { blogPlainText, sanitizeBlogHtml } from "./blog-html.js";

export const platformWebsiteRouter = Router();
const actorId = (response: Response) => response.locals.platformUser.id as string;
const postId = (request: Request) => z.string().uuid().parse(request.params.id);
const publicUrlOrPath = z.string().trim().max(2048).nullable().refine((value) => {
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try { return ["https:", "http:"].includes(new URL(value).protocol); } catch { return false; }
}, "Use an HTTPS URL or a site-relative path");
const socialUrl = z.string().trim().url().max(500).nullable().refine((value) => !value || value.startsWith("https://"), "Social links must use HTTPS");
const IMAGE_TYPES = {
  "image/jpeg": { ext: "jpg", matches: (body: Buffer) => body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff },
  "image/png": { ext: "png", matches: (body: Buffer) => body.length >= 8 && body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  "image/webp": { ext: "webp", matches: (body: Buffer) => body.length >= 12 && body.toString("ascii", 0, 4) === "RIFF" && body.toString("ascii", 8, 12) === "WEBP" },
  "image/x-icon": { ext: "ico", matches: (body: Buffer) => body.length >= 4 && body[0] === 0 && body[1] === 0 && (body[2] === 1 || body[2] === 2) && body[3] === 0 },
  "image/vnd.microsoft.icon": { ext: "ico", matches: (body: Buffer) => body.length >= 4 && body[0] === 0 && body[1] === 0 && (body[2] === 1 || body[2] === 2) && body[3] === 0 },
} as const;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const WebsiteSettingsInput = z.object({
  siteName: z.string().trim().min(2).max(100),
  tagline: z.string().trim().max(240).nullable(),
  logoUrl: publicUrlOrPath,
  footerLogoUrl: publicUrlOrPath,
  faviconUrl: publicUrlOrPath,
  contactPhone: z.string().trim().max(50).nullable(),
  contactEmail: z.string().trim().email().max(254).nullable(),
  contactAddress: z.string().trim().max(250).nullable(),
  contactHours: z.string().trim().max(160).nullable(),
  facebookUrl: socialUrl,
  instagramUrl: socialUrl,
  linkedinUrl: socialUrl,
  youtubeUrl: socialUrl,
  metaTitle: z.string().trim().max(160).nullable(),
  metaDescription: z.string().trim().max(320).nullable(),
});

const BlogInput = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120),
  title: z.string().trim().min(3).max(180),
  excerpt: z.string().trim().min(10).max(500),
  // সম্পাদক থেকে HTML আসে; সংরক্ষণের আগে ছেঁকে নেওয়া হয়। অন্তত ২০ অক্ষরের লেখা অথবা একটি ছবি থাকতে হবে।
  content: z.string().trim().min(1).max(400_000).transform(sanitizeBlogHtml).refine((html) => blogPlainText(html).length >= 20 || /<img/i.test(html), "Write at least 20 characters or add an image."),
  coverImageUrl: publicUrlOrPath,
  tags: z.array(z.string().trim().min(1).max(32)).max(12).transform((tags) => [...new Set(tags.map((tag) => tag.toLowerCase()))]),
  status: z.enum(["DRAFT", "PUBLISHED"]),
});

platformWebsiteRouter.post("/uploads", express.raw({ type: "application/octet-stream", limit: MAX_IMAGE_BYTES }), async (request, response) => {
  if (!Buffer.isBuffer(request.body)) throw new AppError(415, "ERR_IMAGE_BODY", "Unsupported Media Type", "Upload the image as application/octet-stream.");
  // ফাইলের আসল বাইট (magic bytes) দেখে ধরন চেনা হয়; ব্রাউজারের পাঠানো MIME (যেমন image/jpg বা ফাঁকা) ভরসা নয়
  const format = Object.values(IMAGE_TYPES).find((candidate) => candidate.matches(request.body));
  const mime = (Object.entries(IMAGE_TYPES).find(([, candidate]) => candidate === format)?.[0]) ?? request.get("x-image-mime") ?? "";
  if (!format) throw new AppError(422, "ERR_IMAGE_TYPE", "Validation Error", "Use a valid JPEG, PNG, WebP, or ICO image.");
  if (request.body.length === 0 || request.body.length > MAX_IMAGE_BYTES) throw new AppError(422, "ERR_IMAGE_SIZE", "Validation Error", "Image must be between 1 byte and 5 MB.");
  const filename = `${randomUUID()}.${format.ext}`;
  // ছবি optimize (ICO অপরিবর্তিত); নষ্ট ছবি → 422
  const stored = await optimizeFile(mime, request.body).then((r) => r.body).catch(() => { throw new AppError(422, "ERR_IMAGE_TYPE", "Validation Error", "The image could not be processed."); });
  const key = publicAssetKey(filename);
  await blob.put(key, stored, mime);
  const checksum = createHash("sha256").update(stored).digest("hex");
  try {
    await prisma.platformAuditLog.create({ data: {
      platformUserId: actorId(response), action: "platform.website_image.upload", entityType: "website_asset", entityId: filename,
      after: { mimeType: mime, sizeBytes: stored.length, checksumSha256: checksum }, ip: request.ip, requestId: String(request.id),
    } });
  } catch (error) {
    await blob.remove(key).catch(() => undefined);
    throw error;
  }
  request.log?.info({ filename, mime, sizeBytes: stored.length, checksum, uploadedBy: actorId(response) }, "Website image uploaded");
  response.status(201).json({ url: `${request.protocol}://${request.get("host")}/api/v1/site-content/assets/${filename}` });
});

platformWebsiteRouter.get("/settings", async (_request, response) => {
  const settings = await prisma.websiteSettings.findUnique({ where: { id: "default" } });
  response.json({ settings: { ...DEFAULT_WEBSITE_SETTINGS, ...(settings ?? {}) } });
});

platformWebsiteRouter.put("/settings", async (request, response) => {
  const input = WebsiteSettingsInput.parse(request.body);
  const actor = actorId(response);
  const before = await prisma.websiteSettings.findUnique({ where: { id: "default" } });
  const settings = await prisma.$transaction(async (tx) => {
    const updated = await tx.websiteSettings.upsert({
      where: { id: "default" },
      create: { id: "default", ...input, updatedById: actor },
      update: { ...input, updatedById: actor },
    });
    await tx.platformAuditLog.create({ data: {
      platformUserId: actor, action: "platform.website_settings.update", entityType: "website_settings", entityId: "default",
      before: before ? { siteName: before.siteName, contactEmail: before.contactEmail, logoUrl: before.logoUrl, faviconUrl: before.faviconUrl } : undefined,
      after: { siteName: updated.siteName, contactEmail: updated.contactEmail, logoUrl: updated.logoUrl, faviconUrl: updated.faviconUrl },
      ip: request.ip, requestId: String(request.id),
    } });
    return updated;
  });
  response.json({ settings });
});

platformWebsiteRouter.get("/blog-posts", async (request, response) => {
  const query = parseListQuery(request.query, ["createdAt", "updatedAt", "publishedAt", "title", "status"], "updatedAt");
  const filters = z.object({ status: z.enum(["DRAFT", "PUBLISHED"]).optional() }).parse(request.query);
  const where: Prisma.BlogPostWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(query.search ? { OR: [
      { title: { contains: query.search, mode: "insensitive" } },
      { slug: { contains: query.search, mode: "insensitive" } },
    ] } : {}),
  };
  const [data, total] = await prisma.$transaction([
    prisma.blogPost.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take,
      include: { createdBy: { select: { id: true, name: true } }, updatedBy: { select: { id: true, name: true } } },
    }),
    prisma.blogPost.count({ where }),
  ]);
  response.json({ data, meta: paginationMeta(query.page, query.pageSize, total) });
});

platformWebsiteRouter.get("/blog-posts/:id", async (request, response) => {
  const post = await prisma.blogPost.findUnique({ where: { id: postId(request) } });
  if (!post) throw new AppError(404, "ERR_BLOG_POST_NOT_FOUND", "Not Found", "Blog post not found.");
  response.json({ post });
});

platformWebsiteRouter.post("/blog-posts", async (request, response) => {
  const input = BlogInput.parse(request.body);
  const actor = actorId(response);
  if (await prisma.blogPost.findUnique({ where: { slug: input.slug }, select: { id: true } })) {
    throw new AppError(409, "ERR_BLOG_SLUG_EXISTS", "Conflict", "This blog URL slug is already in use.");
  }
  const post = await prisma.$transaction(async (tx) => {
    const created = await tx.blogPost.create({ data: {
      ...input, createdById: actor, updatedById: actor, publishedAt: input.status === "PUBLISHED" ? new Date() : null,
    } });
    await tx.platformAuditLog.create({ data: {
      platformUserId: actor, action: input.status === "PUBLISHED" ? "platform.blog.publish" : "platform.blog.create",
      entityType: "blog_post", entityId: created.id, after: { slug: input.slug, title: input.title, status: input.status },
      ip: request.ip, requestId: String(request.id),
    } });
    return created;
  });
  response.status(201).json({ post });
});

platformWebsiteRouter.patch("/blog-posts/:id", async (request, response) => {
  const id = postId(request);
  const input = BlogInput.parse(request.body);
  const actor = actorId(response);
  const before = await prisma.blogPost.findUnique({ where: { id } });
  if (!before) throw new AppError(404, "ERR_BLOG_POST_NOT_FOUND", "Not Found", "Blog post not found.");
  const conflicting = await prisma.blogPost.findFirst({ where: { slug: input.slug, id: { not: id } }, select: { id: true } });
  if (conflicting) throw new AppError(409, "ERR_BLOG_SLUG_EXISTS", "Conflict", "This blog URL slug is already in use.");
  const post = await prisma.$transaction(async (tx) => {
    const updated = await tx.blogPost.update({ where: { id }, data: {
      ...input, updatedById: actor, publishedAt: input.status === "PUBLISHED" ? before.publishedAt ?? new Date() : before.publishedAt,
    } });
    await tx.platformAuditLog.create({ data: {
      platformUserId: actor, action: before.status !== input.status && input.status === "PUBLISHED" ? "platform.blog.publish" : before.status !== input.status ? "platform.blog.unpublish" : "platform.blog.update",
      entityType: "blog_post", entityId: id,
      before: { slug: before.slug, title: before.title, status: before.status }, after: { slug: input.slug, title: input.title, status: input.status },
      ip: request.ip, requestId: String(request.id),
    } });
    return updated;
  });
  response.json({ post });
});

platformWebsiteRouter.delete("/blog-posts/:id", async (request, response) => {
  const id = postId(request);
  const actor = actorId(response);
  const post = await prisma.blogPost.findUnique({ where: { id } });
  if (!post) throw new AppError(404, "ERR_BLOG_POST_NOT_FOUND", "Not Found", "Blog post not found.");
  await prisma.$transaction(async (tx) => {
    await tx.blogPost.delete({ where: { id } });
    await tx.platformAuditLog.create({ data: {
      platformUserId: actor, action: "platform.blog.delete", entityType: "blog_post", entityId: id,
      before: { slug: post.slug, title: post.title, status: post.status }, ip: request.ip, requestId: String(request.id),
    } });
  });
  response.status(204).end();
});

// ---- মন্তব্য মডারেশন ----
platformWebsiteRouter.get("/blog-posts/:id/comments", async (request, response) => {
  const id = postId(request);
  const data = await prisma.blogComment.findMany({ where: { postId: id }, orderBy: { createdAt: "desc" }, take: 200, select: { id: true, name: true, body: true, hidden: true, createdAt: true } });
  response.json({ data });
});

platformWebsiteRouter.patch("/blog-comments/:commentId", async (request, response) => {
  const commentId = z.string().uuid().parse(request.params.commentId);
  const { hidden } = z.object({ hidden: z.boolean() }).parse(request.body);
  const found = await prisma.blogComment.findUnique({ where: { id: commentId }, select: { id: true } });
  if (!found) throw new AppError(404, "ERR_BLOG_COMMENT_NOT_FOUND", "Not Found", "Comment not found.");
  const comment = await prisma.blogComment.update({ where: { id: commentId }, data: { hidden }, select: { id: true, hidden: true } });
  response.json({ comment });
});

platformWebsiteRouter.delete("/blog-comments/:commentId", async (request, response) => {
  const commentId = z.string().uuid().parse(request.params.commentId);
  await prisma.blogComment.deleteMany({ where: { id: commentId } });
  response.status(204).end();
});
