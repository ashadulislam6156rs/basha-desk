"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { fetchBlogViews, recordBlogView } from "../api/blog-views.api";

const POLL_MS = 15_000;

/** পোস্ট খুললে একবার view গণনা (ট্যাব-সেশনে একবার) + লাইভ সংখ্যা */
export function BlogViewCounter({ slug, initial }: { slug: string; initial: number }) {
  const [views, setViews] = useState(initial);

  useEffect(() => {
    let stopped = false;
    const key = `blog-viewed:${slug}`;
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      recordBlogView(slug).then((count) => { if (!stopped) setViews(count); }).catch(() => sessionStorage.removeItem(key));
    }
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try { const next = await fetchBlogViews([slug]); if (!stopped && typeof next[slug] === "number") setViews(next[slug]); } catch { /* পরের চক্রে */ }
    };
    const timer = window.setInterval(refresh, POLL_MS);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [slug]);

  return (
    <span className="inline-flex items-center gap-1.5" title="মোট ভিউ" aria-label={`${formatNumber(views)} বার দেখা হয়েছে`}>
      <Eye aria-hidden="true" className="size-4" /> <span className="tabular-nums">{formatNumber(views)}</span>
    </span>
  );
}
