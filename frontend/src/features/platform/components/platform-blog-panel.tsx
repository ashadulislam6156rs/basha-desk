"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePlus2, Pencil, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { formatDateTime } from "@/lib/format";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DataTable, type Column } from "@/components/common/data-table";
import { FormField, NativeSelect } from "@/components/common/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { deleteBlogPost, listAdminBlogPosts, saveBlogPost, type PlatformBlogPost } from "../api/platform-website.api";

const queryKey = ["platform", "website", "blog-posts"];
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "ব্লগের কাজটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।";
type BlogDraft = { slug: string; title: string; excerpt: string; content: string; coverImageUrl: string; tags: string; status: "DRAFT" | "PUBLISHED" };
const emptyDraft = (): BlogDraft => ({ slug: "", title: "", excerpt: "", content: "", coverImageUrl: "", tags: "", status: "DRAFT" });

export function PlatformBlogPanel() {
  const client = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"ALL" | PlatformBlogPost["status"]>("ALL");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<PlatformBlogPost | "new" | null>(null);
  const [deleting, setDeleting] = useState<PlatformBlogPost | null>(null);
  const query = useQuery({ queryKey: [...queryKey, { search, status, page }], queryFn: () => listAdminBlogPosts({ search, ...(status === "ALL" ? {} : { status }), page, pageSize: 25 }) });
  const refresh = async () => { await client.invalidateQueries({ queryKey }); await client.invalidateQueries({ queryKey: ["marketing", "blog"] }); };
  const deleteMutation = useMutation({ mutationFn: deleteBlogPost, onSuccess: async () => { toast.success("ব্লগ পোস্ট মুছে ফেলা হয়েছে"); setDeleting(null); await refresh(); }, onError: (error) => toast.error("পোস্ট মুছতে পারেনি", { description: errorText(error) }) });
  const columns = useMemo<Column<PlatformBlogPost>[]>(() => [
    { key: "title", header: "পোস্ট", sortKey: "title", cell: (post) => <span><span className="block font-medium">{post.title}</span><span className="font-mono text-xs text-muted-foreground">/blog/{post.slug}</span></span> },
    { key: "status", header: "অবস্থা", cell: (post) => <Badge variant={post.status === "PUBLISHED" ? "secondary" : "outline"}>{post.status}</Badge> },
    { key: "author", header: "হালনাগাদকারী", cell: (post) => <span className="text-sm">{post.updatedBy?.name ?? post.createdBy?.name ?? "—"}</span> },
    { key: "updatedAt", header: "হালনাগাদের সময়", sortKey: "updatedAt", cell: (post) => <span className="whitespace-nowrap text-xs">{formatDateTime(post.updatedAt, "en")}</span> },
    { key: "actions", header: "কার্যক্রম", align: "right", cell: (post) => <div className="flex justify-end gap-2">{post.status === "PUBLISHED" ? <a className="inline-flex h-8 items-center rounded-md border px-3 text-xs hover:bg-muted" href={`/blog/${post.slug}`} target="_blank" rel="noreferrer">দেখুন</a> : null}<Button size="sm" variant="outline" onClick={() => setEditor(post)}><Pencil /> সম্পাদনা</Button><Button size="icon-sm" variant="destructive" aria-label={`${post.title} মুছুন`} onClick={() => setDeleting(post)}><Trash2 /></Button></div> },
  ], []);
  function submitSearch(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setSearch(searchInput.trim()); setPage(1); }
  return <div className="space-y-4">
    <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-center sm:justify-between"><div><CardTitle>ব্লগ পোস্ট</CardTitle><CardDescription className="mt-1">খসড়া সংরক্ষণ করুন বা পাবলিক ওয়েবসাইটে প্রকাশ করুন।</CardDescription></div><Button onClick={() => setEditor("new")}><FilePlus2 /> নতুন পোস্ট</Button></CardHeader><CardContent className="pt-4"><form className="grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_12rem_auto]" onSubmit={submitSearch}><div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="শিরোনাম বা স্লাগ খুঁজুন" aria-label="ব্লগ পোস্ট খুঁজুন" /></div><NativeSelect value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} aria-label="ব্লগের অবস্থা ফিল্টার"><option value="ALL">সব অবস্থা</option><option value="DRAFT">খসড়া</option><option value="PUBLISHED">প্রকাশিত</option></NativeSelect><Button type="submit" variant="outline">খুঁজুন</Button></form></CardContent></Card>
    <DataTable columns={columns} rows={query.data?.data} rowKey={(post) => post.id} isLoading={query.isLoading} error={query.error} onRetry={() => { void query.refetch(); }} meta={query.data?.meta} onPageChange={setPage} mobileTitle={(post) => post.title} empty={<div className="px-6 py-12 text-center"><p className="font-medium">কোনো ব্লগ পোস্ট নেই</p><p className="mt-1 text-sm text-muted-foreground">প্রথম লেখা তৈরি করে প্রকাশ করুন।</p></div>} />
    <BlogEditor key={editor === "new" ? "new" : editor?.id ?? "closed"} post={editor === "new" ? null : editor} open={editor !== null} onOpenChange={(open) => { if (!open) setEditor(null); }} onSaved={refresh} />
    <ConfirmDialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open) setDeleting(null); }} title="ব্লগ পোস্ট মুছবেন?" description={deleting ? `“${deleting.title}” পাবলিক ওয়েবসাইট থেকেও সরে যাবে।` : undefined} destructive confirmLabel="মুছে ফেলুন" pending={deleteMutation.isPending} onConfirm={() => { if (deleting) deleteMutation.mutate(deleting.id); }} />
  </div>;
}

function BlogEditor({ post, open, onOpenChange, onSaved }: { post: PlatformBlogPost | null; open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<BlogDraft>(() => post ? { slug: post.slug, title: post.title, excerpt: post.excerpt, content: post.content, coverImageUrl: post.coverImageUrl ?? "", tags: post.tags.join(", "), status: post.status } : emptyDraft());
  const mutation = useMutation({ mutationFn: () => saveBlogPost(post?.id ?? null, { slug: draft.slug.trim().toLowerCase(), title: draft.title.trim(), excerpt: draft.excerpt.trim(), content: draft.content.trim(), coverImageUrl: draft.coverImageUrl.trim() || null, tags: draft.tags.split(",").map((tag) => tag.trim()).filter(Boolean), status: draft.status }), onSuccess: async () => { toast.success(draft.status === "PUBLISHED" ? "ব্লগ পোস্ট প্রকাশিত হয়েছে" : "খসড়া সংরক্ষণ হয়েছে"); onOpenChange(false); await onSaved(); }, onError: (error) => toast.error("ব্লগ পোস্ট সংরক্ষণ হয়নি", { description: errorText(error) }) });
  function set<K extends keyof BlogDraft>(key: K, value: BlogDraft[K]) { setDraft((current) => ({ ...current, [key]: value })); }
  return <Dialog open={open} onOpenChange={(next) => { if (!mutation.isPending) onOpenChange(next); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{post ? "ব্লগ পোস্ট সম্পাদনা" : "নতুন ব্লগ পোস্ট"}</DialogTitle><DialogDescription>লেখা সাধারণ টেক্সট হিসেবে দিন; ফাঁকা লাইন দিলে পাবলিক পেজে নতুন অনুচ্ছেদ হবে।</DialogDescription></DialogHeader><form id="platform-blog-form" className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><div className="grid gap-4 sm:grid-cols-2"><FormField id="blog-title" label="শিরোনাম" required><Input id="blog-title" value={draft.title} onChange={(event) => set("title", event.target.value)} minLength={3} maxLength={180} required /></FormField><FormField id="blog-slug" label="ইউআরএল স্লাগ" required><Input id="blog-slug" value={draft.slug} onChange={(event) => set("slug", event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/-{2,}/g, "-"))} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={120} placeholder="property-management-guide" required /><span className="text-xs text-muted-foreground">/blog/{draft.slug || "your-post"}</span></FormField></div><FormField id="blog-excerpt" label="সারসংক্ষেপ" required><textarea id="blog-excerpt" className="min-h-20 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm" value={draft.excerpt} onChange={(event) => set("excerpt", event.target.value)} minLength={10} maxLength={500} required /></FormField><FormField id="blog-content" label="লেখার বিষয়বস্তু" required><textarea id="blog-content" className="min-h-72 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm leading-7" value={draft.content} onChange={(event) => set("content", event.target.value)} minLength={20} maxLength={100000} required /></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="blog-cover" label="কভার ছবির লিংক/পাথ"><Input id="blog-cover" value={draft.coverImageUrl} onChange={(event) => set("coverImageUrl", event.target.value)} placeholder="https://... অথবা /assets/..." /></FormField><FormField id="blog-tags" label="ট্যাগ (কমা দিয়ে আলাদা করুন)"><Input id="blog-tags" value={draft.tags} onChange={(event) => set("tags", event.target.value)} placeholder="ভাড়া, সম্পত্তি" /></FormField></div><FormField id="blog-status" label="অবস্থা"><NativeSelect id="blog-status" value={draft.status} onChange={(event) => set("status", event.target.value as BlogDraft["status"])}><option value="DRAFT">খসড়া</option><option value="PUBLISHED">প্রকাশিত</option></NativeSelect></FormField></form><DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>বাতিল</Button><Button type="submit" form="platform-blog-form" disabled={mutation.isPending}>{mutation.isPending ? "সংরক্ষণ হচ্ছে…" : draft.status === "PUBLISHED" ? "সংরক্ষণ ও প্রকাশ" : "খসড়া সংরক্ষণ"}</Button></DialogFooter></DialogContent></Dialog>;
}
