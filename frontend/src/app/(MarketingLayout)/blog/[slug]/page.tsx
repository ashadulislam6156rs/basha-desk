import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { formatDate } from "@/lib/format";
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
  const paragraphs = post.content?.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean) ?? [];
  return <article className="mx-auto max-w-4xl px-4 pt-32 pb-20 sm:px-6 lg:px-8">
    <Link href="/blog" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" /> সব লেখা</Link>
    <header className="mt-8"><div className="flex flex-wrap gap-2">{post.tags.map((tag) => <span key={tag} className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">{tag}</span>)}</div><h1 className="mt-4 font-brand text-4xl font-bold leading-tight sm:text-5xl">{post.title}</h1><p className="mt-4 text-xl leading-relaxed text-muted-foreground">{post.excerpt}</p>{post.publishedAt ? <time className="mt-5 block text-sm text-muted-foreground">{formatDate(post.publishedAt)}</time> : null}</header>
    {post.coverImageUrl ? <div className="relative mt-8 aspect-[16/8] overflow-hidden rounded-2xl bg-muted"> <Image src={post.coverImageUrl} alt={post.title} fill priority unoptimized className="object-cover" /></div> : null}
    <div className="prose prose-lg mt-10 max-w-none dark:prose-invert">{paragraphs.map((paragraph, index) => <p key={index} className="whitespace-pre-wrap text-base leading-8 text-foreground/90">{paragraph}</p>)}</div>
  </article>;
}
