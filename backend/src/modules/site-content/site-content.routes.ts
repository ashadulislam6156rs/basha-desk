import { Router } from "express";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { parseListQuery, paginationMeta } from "../../common/list-query.js";
import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";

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
  const [data, total] = await prisma.$transaction([
    prisma.blogPost.findMany({ where, orderBy: { [query.sort]: query.order }, skip: query.skip, take: query.take,
      select: { id: true, slug: true, title: true, excerpt: true, coverImageUrl: true, tags: true, publishedAt: true },
    }),
    prisma.blogPost.count({ where }),
  ]);
  response.json({ data, meta: paginationMeta(query.page, query.pageSize, total) });
});

siteContentRouter.get("/blogs/:slug", async (request, response) => {
  const slug = z.string().min(1).max(120).parse(request.params.slug);
  const post = await prisma.blogPost.findFirst({
    where: { slug, status: "PUBLISHED", publishedAt: { not: null } },
    select: { id: true, slug: true, title: true, excerpt: true, content: true, coverImageUrl: true, tags: true, publishedAt: true },
  });
  if (!post) throw new AppError(404, "ERR_BLOG_POST_NOT_FOUND", "Not Found", "Blog post not found.");
  response.json({ post });
});
