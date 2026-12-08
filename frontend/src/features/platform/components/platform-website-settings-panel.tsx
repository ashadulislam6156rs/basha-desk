"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe2, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import type { WebsiteSettings } from "@/features/marketing/api/website-content.api";
import { getWebsiteSettings, saveWebsiteSettings, uploadWebsiteImage } from "../api/platform-website.api";

const queryKey = ["platform", "website", "settings"];
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "সেটিংস সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।";

function ImageUploadField({ id, label, value, onChange, kind = "logo", accept = "image/png,image/jpeg,image/webp" }: { id: string; label: string; value: string | null; onChange: (url: string) => void; kind?: "logo" | "footer" | "favicon"; accept?: string }) {
  const upload = useMutation({ mutationFn: uploadWebsiteImage, onSuccess: (url) => { onChange(url); toast.success("ছবি আপলোড হয়েছে", { description: "সেটিংস সংরক্ষণ করলে পাবলিক ওয়েবসাইটে দেখা যাবে।" }); }, onError: (error) => toast.error("ছবি আপলোড হয়নি", { description: errorText(error) }) });
  const previewUrl = kind === "footer" && value === "/assets/logos/basha-desk-logo.png" ? "/assets/logos/basha-desk-logo-transparent.png" : value;
  return <FormField id={id} label={label}><div className="flex flex-wrap items-center gap-2"><Input id={id} type="file" accept={accept} disabled={upload.isPending} onChange={(event) => { const file = event.target.files?.[0]; if (file) upload.mutate(file); event.currentTarget.value = ""; }} /><span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">{upload.isPending ? "আপলোড হচ্ছে…" : <><Upload className="size-3.5" /> ছবি আপলোড</>}</span></div>{previewUrl ? <div className={`mt-2 grid place-items-center rounded-lg border p-3 ${kind === "favicon" ? "h-20 bg-muted/30" : kind === "footer" ? "h-20 bg-[#0b2e2c]" : "h-20 bg-muted/30"}`}><Image src={previewUrl} alt={`${label} প্রিভিউ`} width={kind === "favicon" ? 32 : 220} height={kind === "favicon" ? 32 : 70} unoptimized className={kind === "favicon" ? "size-8 object-contain" : `max-h-14 w-auto object-contain ${kind === "footer" ? "brightness-0 invert" : ""}`} /></div> : null}</FormField>;
}

export function PlatformWebsiteSettingsPanel() {
  const query = useQuery({ queryKey, queryFn: getWebsiteSettings });
  if (query.isLoading) return <Card><CardContent className="py-8 text-sm text-muted-foreground">সেটিংস লোড হচ্ছে…</CardContent></Card>;
  if (query.isError || !query.data) return <Card><CardContent className="flex items-center justify-between gap-3 py-8"><p role="alert" className="text-sm text-destructive">{errorText(query.error)}</p><Button variant="outline" onClick={() => { void query.refetch(); }}>আবার চেষ্টা করুন</Button></CardContent></Card>;
  return <SettingsForm key={query.data.siteName + query.data.contactEmail} initial={query.data} />;
}

function SettingsForm({ initial }: { initial: WebsiteSettings }) {
  const client = useQueryClient();
  const [form, setForm] = useState(initial);
  const mutation = useMutation({ mutationFn: saveWebsiteSettings, onSuccess: async () => { toast.success("ওয়েবসাইট সেটিংস সংরক্ষণ হয়েছে"); await client.invalidateQueries({ queryKey }); await client.invalidateQueries({ queryKey: ["marketing", "website-settings"] }); }, onError: (error) => toast.error("সেটিংস সংরক্ষণ হয়নি", { description: errorText(error) }) });
  function set<K extends keyof WebsiteSettings>(key: K, value: WebsiteSettings[K]) { setForm((current) => ({ ...current, [key]: value })); }
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const cleaned = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, typeof value === "string" && value.trim() === "" ? null : typeof value === "string" ? value.trim() : value])) as WebsiteSettings; mutation.mutate(cleaned); }
  return <form className="space-y-5" onSubmit={submit}>
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Globe2 className="size-5" /> ব্র্যান্ড পরিচিতি</CardTitle><CardDescription>লোগো বা ফেভিকন ফাইল আপলোড করুন; আপলোডের পর সংরক্ষণ করলে ওয়েবসাইটে প্রয়োগ হবে। সর্বোচ্চ ৫ MB, PNG/JPEG/WebP; ফেভিকনের জন্য ICO-ও চলবে। ব্র্যান্ডের রং এই ফর্মের অংশ নয়।</CardDescription></CardHeader><CardContent className="grid gap-5 md:grid-cols-2">
      <FormField id="website-name" label="ওয়েবসাইটের নাম" required><Input id="website-name" value={form.siteName} onChange={(event) => set("siteName", event.target.value)} minLength={2} maxLength={100} required /></FormField>
      <FormField id="website-tagline" label="ট্যাগলাইন"><Input id="website-tagline" value={form.tagline ?? ""} onChange={(event) => set("tagline", event.target.value || null)} maxLength={240} /></FormField>
      <ImageUploadField id="website-logo" label="হেডার লোগো" value={form.logoUrl} onChange={(url) => set("logoUrl", url)} />
      <ImageUploadField id="website-footer-logo" label="ফুটার লোগো (স্বচ্ছ PNG সুপারিশকৃত; সাদা দেখানো হবে)" value={form.footerLogoUrl} onChange={(url) => set("footerLogoUrl", url)} kind="footer" />
      <ImageUploadField id="website-favicon" label="ফেভিকন প্রিভিউ" value={form.faviconUrl} onChange={(url) => set("faviconUrl", url)} kind="favicon" accept="image/png,image/jpeg,image/webp,image/x-icon,.ico" />
    </CardContent></Card>
    <Card><CardHeader><CardTitle>যোগাযোগের তথ্য</CardTitle><CardDescription>মার্কেটিং ফুটার ও যোগাযোগ ফর্মের ইমেইল/ফোন বার্তায় এই তথ্য ব্যবহার হবে।</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
      <FormField id="contact-email" label="যোগাযোগের ইমেইল"><Input id="contact-email" type="email" value={form.contactEmail ?? ""} onChange={(event) => set("contactEmail", event.target.value || null)} maxLength={254} /></FormField>
      <FormField id="contact-phone" label="যোগাযোগের ফোন"><Input id="contact-phone" type="tel" value={form.contactPhone ?? ""} onChange={(event) => set("contactPhone", event.target.value || null)} maxLength={50} /></FormField>
      <FormField id="contact-address" label="ঠিকানা"><Input id="contact-address" value={form.contactAddress ?? ""} onChange={(event) => set("contactAddress", event.target.value || null)} maxLength={250} /></FormField>
      <FormField id="contact-hours" label="কাজের সময়"><Input id="contact-hours" value={form.contactHours ?? ""} onChange={(event) => set("contactHours", event.target.value || null)} maxLength={160} /></FormField>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>সোশ্যাল লিংক</CardTitle><CardDescription>খালি রাখলে পাবলিক ফুটারে লিংক দেখানো হবে না।</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">{([["facebookUrl", "ফেসবুক লিংক"], ["instagramUrl", "ইনস্টাগ্রাম লিংক"], ["linkedinUrl", "লিংকডইন লিংক"], ["youtubeUrl", "ইউটিউব লিংক"]] as const).map(([key, label]) => <FormField key={key} id={key} label={label}><Input id={key} type="url" placeholder="https://" value={form[key] ?? ""} onChange={(event) => set(key, event.target.value || null)} /></FormField>)}</CardContent></Card>
    <Card><CardHeader><CardTitle>সার্চ ও শেয়ার মেটাডেটা</CardTitle><CardDescription>পাবলিক পেজের ডিফল্ট শিরোনাম, বিবরণ ও শেয়ার প্রিভিউ।</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-2"><FormField id="website-meta-title" label="ডিফল্ট পেজ শিরোনাম"><Input id="website-meta-title" value={form.metaTitle ?? ""} onChange={(event) => set("metaTitle", event.target.value || null)} maxLength={160} /></FormField><FormField id="website-meta-description" label="ডিফল্ট বিবরণ"><textarea id="website-meta-description" className="min-h-24 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm" value={form.metaDescription ?? ""} onChange={(event) => set("metaDescription", event.target.value || null)} maxLength={320} /></FormField></CardContent></Card>
    <div className="flex justify-end"><Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "সংরক্ষণ হচ্ছে…" : "ওয়েবসাইট সেটিংস সংরক্ষণ করুন"}<Save /></Button></div>
  </form>;
}
