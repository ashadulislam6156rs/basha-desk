"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, IdCard, Pencil, Plus, Search, Trash2, UserRound, UsersRound } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/common/form-field";
import { ApiError } from "@/lib/api/api-error";
import { useWorkspace } from "../use-workspace";
import { createRenter, deleteRenter, deleteRenterDocument, downloadRenterDocument, getRenter, listRenterDocuments, listRenters, revealRenterNid, updateRenter, uploadRenterDocument, type Renter, type RenterInput } from "../api/renters.api";

const key = ["workspace", "renters"] as const;
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "আবার চেষ্টা করুন।";
const money = (value = "0") => `৳${Number(value).toLocaleString("bn-BD", { maximumFractionDigits: 2 })}`;
const when = (value: string) => new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium" }).format(new Date(value));
const docKinds = [["NID_FRONT", "NID-এর সামনে"], ["NID_BACK", "NID-এর পেছনে"], ["PHOTO", "ছবি"], ["AGREEMENT_SCAN", "চুক্তির কপি"], ["OTHER", "অন্যান্য"]] as const;

const emptyForm = (): RenterInput => ({ fullName: "", phone: "", email: null, nid: null, addressPermanent: null, occupation: null, emergencyName: null, emergencyPhone: null, notes: null });

async function compressPhoto(file: File) {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) { bitmap.close(); return file; }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.84));
  return blob ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg", lastModified: file.lastModified }) : file;
}

export function RentersPage() {
  const qc = useQueryClient();
  const { can } = useWorkspace();
  const [search, setSearch] = useState("");
  const [occupancy, setOccupancy] = useState<"all" | "active" | "none">("all");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Renter | "new" | null>(null);
  const [form, setForm] = useState<RenterInput>(emptyForm());
  const [selected, setSelected] = useState<string | null>(null);
  const [nidValue, setNidValue] = useState<string | null>(null);
  const [docKind, setDocKind] = useState<string>("OTHER");
  const [file, setFile] = useState<File | null>(null);
  const allowed = useMemo(() => new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]), []);
  const mayCreate = can("renter.create");
  const mayEdit = can("renter.edit");
  const mayDelete = can("renter.delete");
  const listQuery = useQuery({ queryKey: [...key, { search, occupancy, page }], queryFn: () => listRenters({ page, pageSize: 20, search: search || undefined, occupancy, sort: "fullName", order: "asc" }) });
  const detailQuery = useQuery({ queryKey: [...key, "detail", selected], queryFn: () => getRenter(selected!), enabled: Boolean(selected) });
  const docsQuery = useQuery({ queryKey: [...key, "documents", selected], queryFn: () => listRenterDocuments(selected!), enabled: Boolean(selected) && can("renter.view") });
  const invalidate = async () => { await qc.invalidateQueries({ queryKey: key }); };

  const save = useMutation({ mutationFn: () => editor === "new" ? createRenter(form) : updateRenter(editor!.id, form), onSuccess: async () => { toast.success(editor === "new" ? "ভাড়াটিয়া যোগ হয়েছে" : "তথ্য সংরক্ষিত হয়েছে"); setEditor(null); await invalidate(); }, onError: (error) => toast.error("তথ্য সংরক্ষণ করা যায়নি", { description: errorText(error) }) });
  const remove = useMutation({ mutationFn: deleteRenter, onSuccess: async () => { toast.success("ভাড়াটিয়া মুছে ফেলা হয়েছে"); setSelected(null); await invalidate(); }, onError: (error) => toast.error("ভাড়াটিয়াকে মুছতে পারেনি", { description: errorText(error) }) });
  const reveal = useMutation({ mutationFn: revealRenterNid, onSuccess: setNidValue, onError: (error) => toast.error("NID দেখা যায়নি", { description: errorText(error) }) });
  const upload = useMutation({ mutationFn: async ({ renterId, nextFile, kind }: { renterId: string; nextFile: File; kind: string }) => { const processed = kind === "PHOTO" ? await compressPhoto(nextFile) : nextFile; if (processed.size > 10 * 1024 * 1024) throw new Error("ফাইলটি ১০ MB-এর বেশি।"); return uploadRenterDocument(renterId, processed, kind); }, onSuccess: async () => { setFile(null); toast.success("ডকুমেন্ট আপলোড হয়েছে"); await qc.invalidateQueries({ queryKey: [...key, "documents", selected] }); }, onError: (error) => toast.error("ডকুমেন্ট আপলোড হয়নি", { description: errorText(error) }) });
  const removeDoc = useMutation({ mutationFn: ({ renterId, documentId }: { renterId: string; documentId: string }) => deleteRenterDocument(renterId, documentId), onSuccess: async () => { toast.success("ডকুমেন্ট মুছে ফেলা হয়েছে"); await qc.invalidateQueries({ queryKey: [...key, "documents", selected] }); }, onError: (error) => toast.error("ডকুমেন্ট মুছতে পারেনি", { description: errorText(error) }) });

  function openCreate() { setForm(emptyForm()); setEditor("new"); }
  function openEdit(renter: Renter) { setForm({ fullName: renter.fullName, phone: renter.phone, email: renter.email, addressPermanent: renter.addressPermanent, occupation: renter.occupation, emergencyName: renter.emergencyName, emergencyPhone: renter.emergencyPhone, notes: renter.notes }); setEditor(renter); }
  function submit(event: FormEvent) { event.preventDefault(); save.mutate(); }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground">WORKSPACE</p><h1 className="mt-1 font-brand text-3xl">ভাড়াটিয়া</h1><p className="mt-1 text-sm text-muted-foreground">ভাড়াটিয়ার প্রোফাইল, চুক্তি ও পরিচয়পত্র এক জায়গায় রাখুন।</p></div>{mayCreate ? <Button onClick={openCreate}><Plus /> ভাড়াটিয়া যোগ করুন</Button> : null}</header>
    <Card><CardHeader className="pb-3"><CardTitle className="text-base">ভাড়াটিয়ার তালিকা</CardTitle><CardDescription>চলমান চুক্তি ও বকেয়াসহ workspace-এর ভাড়াটিয়া খুঁজুন।</CardDescription><div className="grid gap-2 pt-2 sm:grid-cols-[1fr_200px]"><div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input className="pl-9" placeholder="নাম, ফোন বা ইমেইল দিয়ে খুঁজুন" value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} /></div><NativeSelect aria-label="চুক্তির অবস্থা" value={occupancy} onChange={(e) => { setPage(1); setOccupancy(e.target.value as typeof occupancy); }}><option value="all">সব ভাড়াটিয়া</option><option value="active">চলমান চুক্তি আছে</option><option value="none">চলমান চুক্তি নেই</option></NativeSelect></div></CardHeader><CardContent className="p-0">
      {listQuery.isLoading ? <p className="p-8 text-center text-sm text-muted-foreground">তালিকা আনা হচ্ছে…</p> : listQuery.isError ? <p role="alert" className="p-8 text-center text-sm text-destructive">তালিকা আনা যায়নি। {errorText(listQuery.error)}</p> : !listQuery.data?.data.length ? <div className="p-10 text-center"><UsersRound className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 font-medium">কোনো ভাড়াটিয়া পাওয়া যায়নি</p><p className="mt-1 text-sm text-muted-foreground">নতুন ভাড়াটিয়া যোগ করুন অথবা search বদলান।</p>{mayCreate ? <Button className="mt-4" variant="outline" onClick={openCreate}><Plus /> ভাড়াটিয়া যোগ করুন</Button> : null}</div> : <><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-5 py-3 font-medium">নাম</th><th className="px-4 py-3 font-medium">ফোন</th><th className="px-4 py-3 font-medium">বর্তমান স্পেস</th><th className="px-4 py-3 text-right font-medium">বকেয়া</th><th className="px-5 py-3 text-right font-medium">প্রোফাইল</th></tr></thead><tbody>{listQuery.data.data.map((renter) => <tr key={renter.id} className="border-t border-border hover:bg-muted/20"><td className="px-5 py-3"><p className="font-medium">{renter.fullName}</p><p className="text-xs text-muted-foreground">{renter.email || (renter.nidLast4 ? `NID •••• ${renter.nidLast4}` : "ইমেইল নেই")}</p></td><td className="px-4 py-3">{renter.phone}</td><td className="px-4 py-3">{renter.activeSpaces?.length ? renter.activeSpaces.map((space) => <span key={space.id} className="mr-1 inline-flex rounded-full bg-secondary px-2 py-0.5 text-xs">{space.property.name} · {space.code}</span>) : <span className="text-muted-foreground">চলমান চুক্তি নেই</span>}</td><td className="px-4 py-3 text-right tabular-nums">{money(renter.outstanding)}</td><td className="px-5 py-3 text-right"><Button size="sm" variant="outline" onClick={() => { setSelected(renter.id); setNidValue(null); }}>প্রোফাইল খুলুন</Button></td></tr>)}</tbody></table></div><footer className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground"><span>মোট {listQuery.data.meta.total.toLocaleString("bn-BD")} জন</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={!listQuery.data.meta.hasPreviousPage} onClick={() => setPage((p) => p - 1)}>আগের</Button><span className="px-2 py-2">{page} / {Math.max(1, listQuery.data.meta.totalPages)}</span><Button size="sm" variant="outline" disabled={!listQuery.data.meta.hasNextPage} onClick={() => setPage((p) => p + 1)}>পরের</Button></div></footer></>}
    </CardContent></Card>

    <Dialog open={editor !== null} onOpenChange={(open) => { if (!open && !save.isPending) setEditor(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{editor === "new" ? "নতুন ভাড়াটিয়া" : "ভাড়াটিয়ার তথ্য সম্পাদনা"}</DialogTitle><DialogDescription>যোগাযোগের তথ্য এবং প্রয়োজনীয় পরিচয় তথ্য দিন। NID এনক্রিপ্ট করে রাখা হবে।</DialogDescription></DialogHeader><form id="renter-form" className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
      <label className="space-y-1.5 text-sm">পূর্ণ নাম <span className="text-destructive">*</span><Input required minLength={2} maxLength={160} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
      <label className="space-y-1.5 text-sm">মোবাইল নম্বর <span className="text-destructive">*</span><Input required value={form.phone} placeholder="01712345678" onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
      <label className="space-y-1.5 text-sm">ইমেইল<Input type="email" value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm">NID<Input inputMode="numeric" placeholder={editor === "new" ? "১০, ১৩ বা ১৭ সংখ্যা" : "খালি রাখলে বর্তমান NID থাকবে"} value={form.nid ?? ""} onChange={(e) => setForm({ ...form, nid: e.target.value || (editor === "new" ? null : undefined) })} />{editor && editor !== "new" && editor.nidLast4 ? <button type="button" className="text-xs text-destructive underline" onClick={() => setForm({ ...form, nid: null })}>সংরক্ষিত NID মুছুন</button> : null}</label>
      <label className="space-y-1.5 text-sm">পেশা<Input value={form.occupation ?? ""} onChange={(e) => setForm({ ...form, occupation: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm">জরুরি যোগাযোগের নাম<Input value={form.emergencyName ?? ""} onChange={(e) => setForm({ ...form, emergencyName: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm">জরুরি ফোন<Input value={form.emergencyPhone ?? ""} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm sm:col-span-2">স্থায়ী ঠিকানা<textarea rows={2} className="w-full rounded-lg border bg-background px-3 py-2" value={form.addressPermanent ?? ""} onChange={(e) => setForm({ ...form, addressPermanent: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm sm:col-span-2">নোট<textarea rows={2} className="w-full rounded-lg border bg-background px-3 py-2" value={form.notes ?? ""} onChange={(e) => setForm({ ...form, notes: e.target.value || null })} /></label>
    </form><DialogFooter><Button variant="outline" onClick={() => setEditor(null)}>বাতিল</Button><Button type="submit" form="renter-form" disabled={save.isPending}>{save.isPending ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}</Button></DialogFooter></DialogContent></Dialog>

    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{detailQuery.data?.fullName ?? "ভাড়াটিয়ার প্রোফাইল"}</DialogTitle><DialogDescription>যোগাযোগ, চুক্তি, বকেয়া ও পরিচয়পত্র</DialogDescription></DialogHeader>{detailQuery.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">প্রোফাইল আসছে…</p> : detailQuery.isError ? <p role="alert" className="py-6 text-sm text-destructive">প্রোফাইল আনা যায়নি। {errorText(detailQuery.error)}</p> : detailQuery.data ? <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3"><Metric icon={UserRound} label="মোবাইল" value={detailQuery.data.phone} /><Metric icon={IdCard} label="NID" value={detailQuery.data.nidLast4 ? `•••• ${detailQuery.data.nidLast4}` : "সংরক্ষিত নেই"} /><Metric icon={FileText} label="মোট বকেয়া" value={money(detailQuery.data.outstanding)} /></div>
      {detailQuery.data.nidLast4 && can("renter.edit") ? <div className="flex items-center gap-3 rounded-lg border p-3 text-sm"><span className="flex-1">পূর্ণ NID: {nidValue ?? "•••••••••••••"}</span><Button size="sm" variant="outline" onClick={() => reveal.mutate(detailQuery.data!.id)} disabled={reveal.isPending}>{nidValue ? "আবার দেখুন" : "NID দেখুন"}</Button></div> : null}
      <section><h3 className="mb-2 text-sm font-semibold">প্রোফাইল</h3><div className="grid gap-2 rounded-lg border p-4 text-sm sm:grid-cols-2"><p>ইমেইল: {detailQuery.data.email || "—"}</p><p>পেশা: {detailQuery.data.occupation || "—"}</p><p>জরুরি যোগাযোগ: {detailQuery.data.emergencyName || "—"}</p><p>জরুরি ফোন: {detailQuery.data.emergencyPhone || "—"}</p><p className="sm:col-span-2">স্থায়ী ঠিকানা: {detailQuery.data.addressPermanent || "—"}</p></div></section>
      <section><h3 className="mb-2 text-sm font-semibold">চুক্তির ইতিহাস</h3>{detailQuery.data.agreements.length ? <div className="space-y-2">{detailQuery.data.agreements.map((agreement) => <div key={agreement.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><div><p className="font-medium">{agreement.number} · {agreement.property.name}</p><p className="text-xs text-muted-foreground">{agreement.spaces.map((s) => s.code).join(", ")} · {when(agreement.startDate)}</p></div><span className="rounded-full bg-secondary px-2 py-1 text-xs">{agreement.status}</span></div>)}</div> : <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">এখনো কোনো চুক্তি নেই।</p>}</section>
      <section><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">পরিচয়পত্র ও ডকুমেন্ট</h3><p className="text-xs text-muted-foreground">PDF, JPEG, PNG, WebP · সর্বোচ্চ ১০ MB · ছবির ক্ষেত্রে upload-এর আগে কমপ্রেস হয়</p></div></div>{mayEdit ? <div className="mb-3 flex flex-wrap gap-2"><NativeSelect className="w-auto" value={docKind} onChange={(e) => setDocKind(e.target.value)}>{docKinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</NativeSelect><Input className="max-w-xs" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" capture="environment" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /><Button size="sm" disabled={!file || !allowed.has(file.type) || (docKind !== "PHOTO" && file.size > 10 * 1024 * 1024) || upload.isPending} onClick={() => file && upload.mutate({ renterId: selected!, nextFile: file, kind: docKind })}>{upload.isPending ? "আপলোড হচ্ছে…" : "আপলোড"}</Button></div> : null}{docsQuery.isLoading ? <p className="text-sm text-muted-foreground">ডকুমেন্ট আসছে…</p> : docsQuery.isError ? <p role="alert" className="text-sm text-destructive">ডকুমেন্ট আনা যায়নি</p> : docsQuery.data?.length ? <div className="divide-y rounded-lg border">{docsQuery.data.map((entry) => <div key={entry.id} className="flex items-center gap-3 p-3 text-sm"><FileText className="size-4 text-muted-foreground" /><div className="min-w-0 flex-1"><p className="truncate font-medium">{entry.document.originalName}</p><p className="text-xs text-muted-foreground">{docKinds.find(([k]) => k === entry.kind)?.[1] ?? entry.kind} · {(Number(entry.document.sizeBytes) / 1024).toFixed(0)} KB · {when(entry.createdAt)}</p></div><Button size="sm" variant="outline" onClick={() => downloadRenterDocument(selected!, entry.id, entry.document.originalName)}>ডাউনলোড</Button>{mayEdit ? <Button size="icon-sm" variant="ghost" aria-label="ডকুমেন্ট মুছুন" onClick={() => removeDoc.mutate({ renterId: selected!, documentId: entry.id })}><Trash2 /></Button> : null}</div>)}</div> : <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">কোনো ডকুমেন্ট যোগ করা হয়নি।</p>}</section>
      <footer className="flex flex-wrap justify-end gap-2 border-t pt-3">{can("agreement.create") && can("agreement.approve") ? <a href={`/agreements?renterId=${detailQuery.data.id}`} className="inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium text-primary hover:bg-muted">নতুন জায়গা বরাদ্দ</a> : null}{mayEdit ? <Button variant="outline" onClick={() => openEdit(detailQuery.data!)}><Pencil /> সম্পাদনা</Button> : null}{mayDelete ? <Button variant="destructive" disabled={remove.isPending} onClick={() => { if (window.confirm("এই ভাড়াটিয়াকে মুছবেন? চুক্তি বা পেমেন্টের ইতিহাস থাকলে মুছতে পারবেন না।")) remove.mutate(detailQuery.data!.id); }}><Trash2 /> মুছুন</Button> : null}</footer>
    </div> : null}</DialogContent></Dialog>
  </div>;
}

function Metric({ icon: Icon, label, value }: { icon: typeof UserRound; label: string; value: string }) {
  return <Card className="gap-0"><CardContent className="p-3"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="size-4" />{label}</div><p className="mt-1 font-semibold">{value}</p></CardContent></Card>;
}
