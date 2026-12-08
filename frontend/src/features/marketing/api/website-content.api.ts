import { cacheLife, cacheTag } from "next/cache";
import { apiClient } from "@/lib/api/axios-instance";

export type WebsiteSettings = {
  siteName: string; tagline: string | null; logoUrl: string | null; footerLogoUrl: string | null; faviconUrl: string | null;
  contactPhone: string | null; contactEmail: string | null; contactAddress: string | null; contactHours: string | null;
  facebookUrl: string | null; instagramUrl: string | null; linkedinUrl: string | null; youtubeUrl: string | null;
  metaTitle: string | null; metaDescription: string | null;
};
export type PublicBlogPost = {
  id: string; slug: string; title: string; excerpt: string; content?: string; coverImageUrl: string | null;
  tags: string[]; publishedAt: string | null;
  author?: string; readingMinutes?: number; viewCount?: number;
};

export const FALLBACK_WEBSITE_SETTINGS: WebsiteSettings = {
  siteName: "Basha Desk", tagline: "বাসা ও ভাড়ার সহজ হিসাব",
  logoUrl: "/assets/logos/basha-desk-logo-transparent.png", footerLogoUrl: "/assets/logos/basha-desk-logo-transparent.png", faviconUrl: "/assets/logos/basha-desk-favicon.png",
  contactPhone: "+880 1XXX-XXXXXX", contactEmail: "hello@bashadesk.com", contactAddress: "ঢাকা, বাংলাদেশ", contactHours: "শনি–বৃহস্পতি, সকাল ১০টা – সন্ধ্যা ৭টা",
  facebookUrl: null, instagramUrl: null, linkedinUrl: null, youtubeUrl: null,
  metaTitle: "Basha Desk | বাসা ও ভাড়ার সহজ হিসাব", metaDescription: "বাংলাদেশের বাড়িওয়ালা ও প্রপার্টি কোম্পানির জন্য ভাড়া, ভাড়াটিয়া, চুক্তি ও আদায়ের সফটওয়্যার। পুরোপুরি বাংলায়, ১২ মাস ফ্রি.",
};

export async function getPublicWebsiteSettings() {
  const response = await apiClient.get<WebsiteSettings>("/site-content/settings");
  return response.data;
}
export async function listPublicBlogPosts(page = 1) {
  const response = await apiClient.get<{ data: PublicBlogPost[]; meta: { page: number; total: number; totalPages: number; hasNextPage: boolean } }>("/site-content/blogs", { params: { page, pageSize: 12, sort: "publishedAt", order: "desc" } });
  return response.data;
}
export async function getPublicBlogPost(slug: string) {
  const response = await apiClient.get<{ post: PublicBlogPost }>(`/site-content/blogs/${encodeURIComponent(slug)}`);
  return response.data.post;
}

export async function fetchPublicWebsiteSettingsServer(): Promise<WebsiteSettings> {
  "use cache";
  // Cached so root-layout metadata does not block prerendering (cacheComponents).
  cacheLife("minutes");
  cacheTag("website-settings");
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
  try {
    const response = await fetch(`${base}/site-content/settings`);
    if (response.ok) return await response.json() as WebsiteSettings;
  } catch { /* Use source-controlled defaults if API is temporarily unavailable. */ }
  return FALLBACK_WEBSITE_SETTINGS;
}

export async function listPublicBlogPostsServer() {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
  try {
    const response = await fetch(`${base}/site-content/blogs?page=1&pageSize=12&sort=publishedAt&order=desc`, { cache: "no-store" });
    if (response.ok) return await response.json() as { data: PublicBlogPost[]; meta: { page: number; total: number; totalPages: number; hasNextPage: boolean } };
  } catch { /* Render the empty state if the content API is unavailable. */ }
  return { data: [], meta: { page: 1, total: 0, totalPages: 0, hasNextPage: false } };
}
export async function getPublicBlogPostServer(slug: string) {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
  try {
    const response = await fetch(`${base}/site-content/blogs/${encodeURIComponent(slug)}`, { cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json() as { post: PublicBlogPost }).post;
  } catch { return null; }
}
