import type { Metadata } from "next";
import { Newspaper } from "lucide-react";
import { BlogGrid } from "@/features/marketing/components/blog-grid";
import { fetchPublicWebsiteSettingsServer, listPublicBlogPostsServer } from "@/features/marketing/api/website-content.api";

export const metadata: Metadata = { title: "ব্লগ" };

export default async function BlogIndexPage() {
  const [{ data: posts }, settings] = await Promise.all([listPublicBlogPostsServer(), fetchPublicWebsiteSettingsServer()]);
  return <div className="mx-auto max-w-7xl px-4 pt-32 pb-20 sm:px-6 lg:px-8">
    <header className="max-w-2xl"><p className="text-sm font-semibold tracking-widest text-primary">{settings.siteName} BLOG</p><h1 className="mt-3 font-brand text-4xl font-bold sm:text-5xl">বাসা ও ভাড়ার কথা</h1><p className="mt-4 text-lg text-muted-foreground">{settings.tagline || `${settings.siteName}-এর খবর, পরামর্শ ও নতুন লেখা।`}</p></header>
    {posts.length ? <BlogGrid posts={posts} /> : <div className="mt-12 rounded-2xl border border-dashed border-border bg-card p-10 text-center"><Newspaper className="mx-auto size-10 text-muted-foreground" /><h2 className="mt-4 text-lg font-semibold">শিগগিরই লেখা আসছে</h2><p className="mt-2 text-sm text-muted-foreground">নতুন লেখা প্রকাশ হলে এখানে দেখা যাবে।</p></div>}
  </div>;
}
