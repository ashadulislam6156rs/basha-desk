"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Heart, MessageCircle, Send, ThumbsUp, UserRound } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  fetchBlogEngagement, listBlogComments, postBlogComment, reactToBlog,
  type BlogComment, type BlogEngagement,
} from "../api/blog-views.api";

const POLL_MS = 20_000;
const VISITOR_KEY = "blog-visitor-id";
const NAME_KEY = "blog-commenter-name";

function visitorId() {
  let id = localStorage.getItem(VISITOR_KEY);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(VISITOR_KEY, id); }
  return id;
}

/** পোস্টের নিচে: like / love এবং মন্তব্য (বেনামী ভিজিটর-আইডি, লগইন লাগে না) */
export function BlogEngagementBar({ slug, initialComments = 0 }: { slug: string; initialComments?: number }) {
  const [vid, setVid] = useState("");
  const [stats, setStats] = useState<BlogEngagement>({ likes: 0, loves: 0, comments: initialComments, mine: null });
  const [comments, setComments] = useState<BlogComment[]>([]);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [sending, setSending] = useState(false);

  const refresh = useCallback(async (id: string) => {
    if (document.visibilityState !== "visible") return;
    try {
      const [next, list] = await Promise.all([fetchBlogEngagement(slug, id), listBlogComments(slug)]);
      setStats(next); setComments(list);
    } catch { /* পরের চক্রে আবার */ }
  }, [slug]);

  useEffect(() => {
    const id = visitorId();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage শুধু ক্লায়েন্টে পড়া যায়
    setVid(id); setName(localStorage.getItem(NAME_KEY) ?? "");
    void refresh(id);
    const timer = window.setInterval(() => void refresh(id), POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function react(type: "LIKE" | "LOVE") {
    if (!vid) return;
    const previous = stats;
    // আশাবাদী আপডেট: সঙ্গে সঙ্গে বদলে দেখাই, ব্যর্থ হলে ফেরত
    const dec = (key: "likes" | "loves") => Math.max(0, stats[key] - 1);
    const next = { ...stats, mine: stats.mine === type ? null : type } as BlogEngagement;
    if (stats.mine === "LIKE") next.likes = dec("likes");
    if (stats.mine === "LOVE") next.loves = dec("loves");
    if (stats.mine !== type) { if (type === "LIKE") next.likes += 1; else next.loves += 1; }
    setStats(next);
    try { setStats(await reactToBlog(slug, vid, type)); } catch { setStats(previous); toast.error("প্রতিক্রিয়া সংরক্ষণ হয়নি, আবার চেষ্টা করুন"); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!vid || sending) return;
    if (name.trim().length < 2) return void toast.error("আপনার নাম লিখুন (কমপক্ষে ২ অক্ষর)");
    if (body.trim().length < 2) return void toast.error("মন্তব্য লিখুন");
    setSending(true);
    try {
      localStorage.setItem(NAME_KEY, name.trim());
      const created = await postBlogComment(slug, { visitorId: vid, name: name.trim(), body: body.trim(), website: honeypot });
      if (created) { setComments((list) => [created, ...list]); setStats((s) => ({ ...s, comments: s.comments + 1 })); }
      setBody(""); toast.success("মন্তব্য যোগ হয়েছে");
    } catch (error) {
      toast.error("মন্তব্য পাঠানো যায়নি", { description: error instanceof ApiError ? error.message : "একটু পরে আবার চেষ্টা করুন।" });
    } finally { setSending(false); }
  }

  const reactionBtn = (type: "LIKE" | "LOVE", count: number, label: string, Icon: typeof Heart) => {
    const active = stats.mine === type;
    return <button type="button" onClick={() => void react(type)} aria-pressed={active} aria-label={`${label} (${formatNumber(count)})`}
      className={cn("inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors", active ? (type === "LOVE" ? "border-rose-500 bg-rose-500/10 text-rose-600" : "border-primary bg-primary/10 text-primary") : "hover:bg-muted")}>
      <Icon aria-hidden="true" className={cn("size-4", active && "fill-current")} /> {label} <span className="tabular-nums">{formatNumber(count)}</span>
    </button>;
  };

  return <section className="mt-14 border-t pt-8" aria-label="প্রতিক্রিয়া ও মন্তব্য">
    <div className="flex flex-wrap items-center gap-3">
      {reactionBtn("LIKE", stats.likes, "লাইক", ThumbsUp)}
      {reactionBtn("LOVE", stats.loves, "লাভ", Heart)}
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><MessageCircle aria-hidden="true" className="size-4" /> <span className="tabular-nums">{formatNumber(stats.comments)}</span> মন্তব্য</span>
    </div>

    <h2 className="mt-8 text-xl font-semibold">মন্তব্য</h2>
    <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border bg-card p-4">
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="আপনার নাম" aria-label="আপনার নাম" className="h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} rows={3} placeholder="আপনার মতামত লিখুন…" aria-label="মন্তব্য" className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      {/* honeypot: বট পূরণ করে, মানুষ দেখে না */}
      <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} className="absolute -left-[9999px] h-0 w-0 opacity-0" name="website" />
      <div className="flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{formatNumber(body.length)}/১০০০</span>
        <button type="submit" disabled={sending} className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"><Send aria-hidden="true" className="size-4" /> {sending ? "পাঠানো হচ্ছে…" : "মন্তব্য করুন"}</button></div>
    </form>

    <ul className="mt-6 space-y-4">
      {comments.length === 0 ? <li className="text-sm text-muted-foreground">এখনও কোনো মন্তব্য নেই — প্রথম মন্তব্যটি আপনিই করুন।</li> : null}
      {comments.map((c) => <li key={c.id} className="flex gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground"><UserRound aria-hidden="true" className="size-4" /></span>
        <div className="min-w-0 flex-1 rounded-xl bg-muted/40 px-4 py-3"><div className="flex flex-wrap items-baseline gap-x-2"><span className="font-medium">{c.name}</span><time className="text-xs text-muted-foreground">{formatDateTime(c.createdAt)}</time></div><p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{c.body}</p></div>
      </li>)}
    </ul>
  </section>;
}
