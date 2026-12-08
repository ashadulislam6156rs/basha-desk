import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, Clock, Eye, Home, Newspaper, UserRound } from "lucide-react";
import { formatDate, formatNumber } from "@/lib/format";
import type { PublicBlogPost } from "../api/website-content.api";

/** পাবলিক ব্লগ কার্ড: ছবি → ট্যাগ → শিরোনাম → তারিখ | লেখক | পড়ার সময় → সারসংক্ষেপ → "আরও পড়ুন" + দেখার সংখ্যা */
export function BlogCard({ post, views }: { post: PublicBlogPost; views: number }) {
  const tag = post.tags[0];
  return (
    <article className="group h-full">
      <Link href={`/blog/${post.slug}`} className="flex h-full flex-col overflow-hidden rounded-3xl border border-border/70 bg-card shadow-[0_8px_30px_-12px_rgba(17,79,77,0.25)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-14px_rgba(17,79,77,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div className="relative aspect-[16/10] overflow-hidden bg-muted">
          {post.coverImageUrl ? (
            <Image src={post.coverImageUrl} alt="" fill unoptimized className="object-cover transition-transform duration-500 group-hover:scale-105" />
          ) : (
            <div className="grid h-full place-items-center bg-gradient-to-br from-primary/10 to-primary/5 text-primary/50"><Newspaper className="size-14" /></div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-6">
          {tag ? (
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground">
              <Home aria-hidden="true" className="size-4" /> {tag}
            </span>
          ) : null}

          <h2 className="mt-4 line-clamp-2 font-brand text-2xl leading-snug font-bold text-foreground">{post.title}</h2>

          <div className="mt-3 flex flex-nowrap items-center gap-x-2 whitespace-nowrap text-xs text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
            {post.publishedAt ? <span className="inline-flex items-center gap-1"><CalendarDays aria-hidden="true" className="size-3.5" />{formatDate(post.publishedAt)}</span> : null}
            {post.author ? <><span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-border" /><span className="inline-flex items-center gap-1 min-w-0 truncate"><UserRound aria-hidden="true" className="size-3.5" /><span className="truncate">{post.author}</span></span></> : null}
            {post.readingMinutes ? <><span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-border" /><span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="size-3.5" />{formatNumber(post.readingMinutes)} মিনিট পড়া</span></> : null}
          </div>

          <p className="mt-4 line-clamp-4 text-base leading-relaxed text-foreground/80">{post.excerpt}</p>

          <div className="mt-auto flex items-center justify-between gap-3 pt-6">
            <span className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors group-hover:bg-primary-hover">
              আরও পড়ুন <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" title="মোট ভিউ" aria-label={`${formatNumber(views)} বার দেখা হয়েছে`}>
              <Eye aria-hidden="true" className="size-4" />
              <span className="tabular-nums">{formatNumber(views)}</span>
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
