import { Router } from "express";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { blogContentToHtml, readingMinutes } from "../platform-website/blog-html.js";
import { AppError } from "../../common/app-error.js";
import { parseListQuery, paginationMeta } from "../../common/list-query.js";
import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";
import { publicCommentRateLimit } from "../../middleware/rate-limit.js";

export const siteContentRouter = Router();

export const DEFAULT_WEBSITE_SETTINGS = {
  siteName: "Basha Desk",
  tagline: "বাসা ও ভাড়ার সহজ হিসাব",
  logoUrl: "/assets/logos/basha-desk-logo-transparent.png",
  footerLogoUrl: "/assets/logos/basha-desk-logo-transparent.png",
  faviconUrl: "/assets/logos/basha-desk-favicon.png",
  contactPhone: "+880 1XXX-XXXXXX",
  contactEmail: "hello@bashadesk.com",
  contactAddress: "ঢাকা, বাংলাদেশ",
  contactHours: "শনি–বৃহস্পতি, সকাল ১০টা – সন্ধ্যা ৭টা",
  facebookUrl: null,
  instagramUrl: null,
  linkedinUrl: null,
  youtubeUrl: null,
  metaTitle: "Basha Desk | বাসা ও ভাড়ার সহজ হিসাব",
  metaDescription: "বাংলাদেশের বাড়িওয়ালা ও প্রপার্টি কোম্পানির জন্য ভাড়া, ভাড়াটিয়া, চুক্তি ও আদায়ের সফটওয়্যার। পুরোপুরি বাংলায়, ১২ মাস ফ্রি।",
};

siteContentRouter.get("/assets/:filename", async (request, response, next) => {
  const filename = String(request.params.filename);
  const match = /^([0-9a-f-]{36})\.(jpg|png|webp|ico)$/.exec(filename);
  if (!match) return next(new AppError(404, "ERR_SITE_ASSET_NOT_FOUND", "Not Found", "Website image not found."));
  const mime = ({ jpg: "image/jpeg", png: "image/png", webp: "image/webp", ico: "image/x-icon" } as const)[match[2] as "jpg" | "png" | "webp" | "ico"];
  try {
    const content = await readFile(path.resolve(process.cwd(), env.DOCUMENT_STORAGE_DIR, "site-assets", filename));
    response.setHeader("Content-Type", mime);
    response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.send(content);
  } catch {
    next(new AppError(404, "ERR_SITE_ASSET_NOT_FOUND", "Not Found", "Website image not found."));
  }
});

siteContentRouter.get("/settings", async (_request, response) => {
  const settings = await prisma.websiteSettings.findUnique({ where: { id: "default" } });
  response.json({ ...DEFAULT_WEBSITE_SETTINGS, ...(settings ? {
    siteName: settings.siteName, tagline: settings.tagline, logoUrl: settings.logoUrl, footerLogoUrl: settings.footerLogoUrl,
    faviconUrl: settings.faviconUrl, contactPhone: settings.contactPhone, contactEmail: settings.contactEmail,
    contactAddress: settings.contactAddress, contactHours: settings.contactHours, facebookUrl: settings.facebookUrl,
    instagramUrl: settings.instagramUrl, linkedinUrl: settings.linkedinUrl, youtubeUrl: settings.youtubeUrl,
    metaTitle: settings.metaTitle, metaDescription: settings.metaDescription,
  } : {}) });
});

siteContentRouter.get("/blogs", async (request, response) => {
  const query = parseListQuery(request.query, ["publishedAt", "createdAt", "title"], "publishedAt");
  const where = { status: "PUBLISHED" as const, publishedAt: { not: null }, ...(query.search ? { OR: [
    { title: { contains: query.search, mode: "insensitive" as const } },
    { excerpt: { contains: query.search, mode: "insensitive" as const } },
    { tags: { has: query.search.toLowerCase() } },
  ] } : {}) };
  const [rows, total] = await prisma.$transaction([
    prisma.blogPost.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take,
      select: { id: true, slug: true, title: true, excerpt: true, content: true, coverImageUrl: true, tags: true, publishedAt: true, viewCount: true, createdBy: { select: { name: true } } },
    }),
    prisma.blogPost.count({ where }),
  ]);
  // content পাঠানো হয় না — শুধু পড়ার সময় হিসাব করে
  const data = rows.map(({ content, createdBy, ...post }) => ({ ...post, author: createdBy.name, readingMinutes: readingMinutes(content) }));
  response.json({ data, meta: paginationMeta(query.page, query.pageSize, total) });
});

siteContentRouter.get("/blogs/:slug", async (request, response) => {
  const slug = z.string().min(1).max(120).parse(request.params.slug);
  const post = await prisma.blogPost.findFirst({
    where: { slug, status: "PUBLISHED", publishedAt: { not: null } },
    select: { id: true, slug: true, title: true, excerpt: true, content: true, coverImageUrl: true, tags: true, publishedAt: true, viewCount: true, createdBy: { select: { name: true } } },
  });
  if (!post) throw new AppError(404, "ERR_BLOG_POST_NOT_FOUND", "Not Found", "Blog post not found.");
  // পাবলিক পেজে HTML হিসেবে বসে: পড়ার সময়ও ছেঁকে নেওয়া (পুরনো সাধারণ-টেক্সট পোস্ট অনুচ্ছেদ-HTML হয়ে যায়)
  const { createdBy, ...rest } = post;
  response.json({ post: { ...rest, author: createdBy.name, readingMinutes: readingMinutes(post.content), content: blogContentToHtml(post.content) } });
});

// ---- দেখার সংখ্যা (view count) ----
// একই ভিজিটর (IP + পোস্ট) ৩০ মিনিটে একবারই গণনা হয়; সার্ভার মেমরিতে রাখা (restart এ শূন্য, গণনার জন্য যথেষ্ট)
const VIEW_WINDOW_MS = 30 * 60 * 1000;
const recentViews = new Map<string, number>();
setInterval(() => { const now = Date.now(); for (const [key, at] of recentViews) if (now - at > VIEW_WINDOW_MS) recentViews.delete(key); }, 10 * 60 * 1000).unref();

siteContentRouter.post("/blogs/:slug/view", async (request, response) => {
  const slug = z.string().min(1).max(120).parse(request.params.slug);
  const key = `${request.ip}|${slug}`;
  const last = recentViews.get(key);
  const counted = !last || Date.now() - last > VIEW_WINDOW_MS;
  if (counted) recentViews.set(key, Date.now());
  const post = counted
    ? await prisma.blogPost.updateMany({ where: { slug, status: "PUBLISHED", publishedAt: { not: null } }, data: { viewCount: { increment: 1 } } }).then(async (r) => (r.count ? prisma.blogPost.findUnique({ where: { slug }, select: { viewCount: true } }) : null))
    : await prisma.blogPost.findFirst({ where: { slug, status: "PUBLISHED", publishedAt: { not: null } }, select: { viewCount: true } });
  if (!post) throw new AppError(404, "ERR_BLOG_POST_NOT_FOUND", "Not Found", "Blog post not found.");
  response.setHeader("Cache-Control", "no-store");
  response.json({ viewCount: post.viewCount, counted });
});

// লাইভ আপডেটের জন্য হালকা endpoint: ?slugs=a,b,c → { views: { a: 12, b: 3 } }
siteContentRouter.get("/blog-views", async (request, response) => {
  const slugs = z.string().max(2000).default("").parse(request.query.slugs).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 50);
  const rows = slugs.length ? await prisma.blogPost.findMany({ where: { slug: { in: slugs }, status: "PUBLISHED", publishedAt: { not: null } }, select: { slug: true, viewCount: true } }) : [];
  response.setHeader("Cache-Control", "no-store");
  response.json({ views: Object.fromEntries(rows.map((r) => [r.slug, r.viewCount])) });
});

// ---- like / love ও মন্তব্য ----
const REACTION_TYPES = ["LIKE", "LOVE"] as const;
const visitorIdSchema = z.string().trim().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/);

async function publishedPostId(slug: string) {
  const post = await prisma.blogPost.findFirst({ where: { slug, status: "PUBLISHED", publishedAt: { not: null } }, select: { id: true } });
  if (!post) throw new AppError(404, "ERR_BLOG_POST_NOT_FOUND", "Not Found", "Blog post not found.");
  return post.id;
}

async function reactionSummary(postId: string, visitorId?: string) {
  const [groups, mine, comments] = await Promise.all([
    prisma.blogReaction.groupBy({ by: ["type"], where: { postId }, _count: { _all: true } }),
    visitorId ? prisma.blogReaction.findUnique({ where: { postId_visitorId: { postId, visitorId } }, select: { type: true } }) : null,
    prisma.blogComment.count({ where: { postId, hidden: false } }),
  ]);
  const count = (type: string) => groups.find((g) => g.type === type)?._count._all ?? 0;
  return { likes: count("LIKE"), loves: count("LOVE"), comments, mine: mine?.type ?? null };
}

siteContentRouter.get("/blogs/:slug/engagement", async (request, response) => {
  const slug = z.string().min(1).max(120).parse(request.params.slug);
  const visitorId = visitorIdSchema.optional().parse(request.query.visitorId);
  response.setHeader("Cache-Control", "no-store");
  response.json(await reactionSummary(await publishedPostId(slug), visitorId));
});

// একই type আবার পাঠালে সরে যায়, অন্য type পাঠালে বদলে যায়
siteContentRouter.post("/blogs/:slug/react", async (request, response) => {
  const slug = z.string().min(1).max(120).parse(request.params.slug);
  const { visitorId, type } = z.object({ visitorId: visitorIdSchema, type: z.enum(REACTION_TYPES) }).parse(request.body);
  const postId = await publishedPostId(slug);
  const existing = await prisma.blogReaction.findUnique({ where: { postId_visitorId: { postId, visitorId } } });
  if (existing?.type === type) await prisma.blogReaction.delete({ where: { id: existing.id } });
  else await prisma.blogReaction.upsert({ where: { postId_visitorId: { postId, visitorId } }, create: { postId, visitorId, type }, update: { type } });
  response.setHeader("Cache-Control", "no-store");
  response.json(await reactionSummary(postId, visitorId));
});

siteContentRouter.get("/blogs/:slug/comments", async (request, response) => {
  const slug = z.string().min(1).max(120).parse(request.params.slug);
  const postId = await publishedPostId(slug);
  const rows = await prisma.blogComment.findMany({ where: { postId, hidden: false }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, name: true, body: true, createdAt: true } });
  response.setHeader("Cache-Control", "no-store");
  response.json({ data: rows });
});

siteContentRouter.post("/blogs/:slug/comments", publicCommentRateLimit, async (request, response) => {
  const slug = z.string().min(1).max(120).parse(request.params.slug);
  const input = z.object({
    visitorId: visitorIdSchema,
    name: z.string().trim().min(2).max(60),
    body: z.string().trim().min(2).max(1000),
    website: z.string().max(200).optional(), // honeypot: মানুষ এটি ফাঁকা রাখে
  }).parse(request.body);
  const postId = await publishedPostId(slug);
  if (input.website) { response.status(201).json({ comment: null }); return; }
  const comment = await prisma.blogComment.create({ data: { postId, visitorId: input.visitorId, name: input.name, body: input.body }, select: { id: true, name: true, body: true, createdAt: true } });
  response.status(201).json({ comment });
});
