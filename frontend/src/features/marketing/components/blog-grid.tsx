"use client";

import { useEffect, useState } from "react";
import { fetchBlogViews } from "../api/blog-views.api";
import type { PublicBlogPost } from "../api/website-content.api";
import { BlogCard } from "./blog-card";

const POLL_MS = 15_000;

/** কার্ডের গ্রিড; ট্যাব খোলা থাকলে প্রতি ১৫ সেকেন্ডে দেখার সংখ্যা হালনাগাদ হয় (এক request এ সব পোস্ট) */
export function BlogGrid({ posts }: { posts: PublicBlogPost[] }) {
  const [views, setViews] = useState<Record<string, number>>(() => Object.fromEntries(posts.map((p) => [p.slug, p.viewCount ?? 0])));

  useEffect(() => {
    const slugs = posts.map((p) => p.slug);
    if (!slugs.length) return;
    let stopped = false;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await fetchBlogViews(slugs);
        if (!stopped) setViews((current) => ({ ...current, ...next }));
      } catch { /* পরের চক্রে আবার চেষ্টা */ }
    };
    const timer = window.setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [posts]);

  return (
    <div className="mt-12 grid gap-8 md:grid-cols-2 xl:grid-cols-3">
      {posts.map((post) => <BlogCard key={post.id} post={post} views={views[post.slug] ?? post.viewCount ?? 0} />)}
    </div>
  );
}
