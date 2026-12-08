import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock, UserRound } from "lucide-react";
import { formatDate, formatNumber } from "@/lib/format";
import { BlogEngagementBar } from "@/features/marketing/components/blog-engagement";
import { BlogViewCounter } from "@/features/marketing/components/blog-view-counter";
import { getPublicBlogPostServer } from "@/features/marketing/api/website-content.api";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublicBlogPostServer(slug);
  if (!post) return { title: "লেখা পাওয়া যায়নি" };
  return { title: post.title, description: post.excerpt, openGraph: { title: post.title, description: post.excerpt, images: post.coverImageUrl ? [post.coverImageUrl] : undefined, type: "article", publishedTime: post.publishedAt ?? undefined } };
}

export default async function PublicBlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getPublicBlogPostServer(slug);
  if (!post) notFound();
  return <article className="mx-auto max-w-4xl px-4 pt-32 pb-20 sm:px-6 lg:px-8">
    <Link href="/blog" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" /> সব লেখা</Link>
    <header className="mt-8"><div className="flex flex-wrap gap-2">{post.tags.map((tag) => <span key={tag} className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">{tag}</span>)}</div><h1 className="mt-4 font-brand text-4xl font-bold leading-tight sm:text-5xl">{post.title}</h1><p className="mt-4 text-xl leading-relaxed text-muted-foreground">{post.excerpt}</p><div className="mt-5 flex flex-nowrap items-center gap-x-2.5 overflow-x-auto whitespace-nowrap pb-1 text-xs text-muted-foreground sm:gap-x-3 sm:text-sm [&_svg]:shrink-0">{post.publishedAt ? <time className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden="true" className="size-4" />{formatDate(post.publishedAt)}</time> : null}{post.author ? <><span aria-hidden="true" className="h-4 w-px bg-border" /><span className="inline-flex items-center gap-1.5"><UserRound aria-hidden="true" className="size-4" />{post.author}</span></> : null}{post.readingMinutes ? <><span aria-hidden="true" className="h-4 w-px bg-border" /><span className="inline-flex items-center gap-1.5"><Clock aria-hidden="true" className="size-4" />{formatNumber(post.readingMinutes)} মিনিট পড়া</span></> : null}<span aria-hidden="true" className="h-4 w-px bg-border" /><BlogViewCounter slug={post.slug} initial={post.viewCount ?? 0} /></div></header>
    {post.coverImageUrl ? <div className="relative mt-8 aspect-[16/8] overflow-hidden rounded-2xl bg-muted"> <Image src={post.coverImageUrl} alt={post.title} fill priority unoptimized className="object-cover" /></div> : null}
    {/* content সার্ভারে ছেঁকে (sanitize) সংরক্ষিত ও পাঠানো হয় — সম্পাদকের মতোই .rich-content */}
    <div className="rich-content mt-10" dangerouslySetInnerHTML={{ __html: post.content ?? "" }} />
    <BlogEngagementBar slug={post.slug} />
  </article>;
}
