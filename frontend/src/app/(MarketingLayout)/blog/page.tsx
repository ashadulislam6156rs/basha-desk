import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Newspaper } from "lucide-react";
import { formatDate } from "@/lib/format";
import { fetchPublicWebsiteSettingsServer, listPublicBlogPostsServer } from "@/features/marketing/api/website-content.api";

export const metadata: Metadata = { title: "ব্লগ" };

export default async function BlogIndexPage() {
  const [{ data: posts }, settings] = await Promise.all([listPublicBlogPostsServer(), fetchPublicWebsiteSettingsServer()]);
  return <div className="mx-auto max-w-7xl px-4 pt-32 pb-20 sm:px-6 lg:px-8">
    <header className="max-w-2xl"><p className="text-sm font-semibold tracking-widest text-primary">{settings.siteName} BLOG</p><h1 className="mt-3 font-brand text-4xl font-bold sm:text-5xl">বাসা ও ভাড়ার কথা</h1><p className="mt-4 text-lg text-muted-foreground">{settings.tagline || `${settings.siteName}-এর খবর, পরামর্শ ও নতুন লেখা।`}</p></header>
    {posts.length ? <div className="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-3">{posts.map((post) => <article key={post.id} className="overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-lg"><Link href={`/blog/${post.slug}`} className="block"><div className="relative aspect-[16/9] bg-muted">{post.coverImageUrl ? <Image src={post.coverImageUrl} alt="" fill unoptimized className="object-cover" /> : <div className="grid h-full place-items-center text-primary/50"><Newspaper className="size-12" /></div>}</div><div className="p-5">{post.publishedAt ? <time className="text-xs text-muted-foreground">{formatDate(post.publishedAt)}</time> : null}<h2 className="mt-2 text-xl font-semibold">{post.title}</h2><p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{post.excerpt}</p><span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-primary">পড়ুন <ArrowRight className="size-4" /></span></div></Link></article>)}</div> : <div className="mt-12 rounded-2xl border border-dashed border-border bg-card p-10 text-center"><Newspaper className="mx-auto size-10 text-muted-foreground" /><h2 className="mt-4 text-lg font-semibold">শিগগিরই লেখা আসছে</h2><p className="mt-2 text-sm text-muted-foreground">নতুন লেখা প্রকাশ হলে এখানে দেখা যাবে।</p></div>}
  </div>;
}
