"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, FileText, IdCard, Pencil, Plus, Search, Trash2, UserRound, UsersRound } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/common/form-field";
import { ApiError } from "@/lib/api/api-error";
import { getUiLanguage, tr, useT } from "@/lib/ui-language";
import { useWorkspace } from "../use-workspace";
import { createRenter, deleteRenter, deleteRenterDocument, downloadRenterDocument, getRenter, getRenterDocumentBlob, listRenterDocuments, listRenters, revealRenterNid, updateRenter, uploadRenterDocument, type Renter, type RenterInput } from "../api/renters.api";

const key = ["workspace", "renters"] as const;
const errorText = (error: unknown) => error instanceof ApiError ? error.message : tr("আবার চেষ্টা করুন।", "Please try again.");
const money = (value = "0") => `৳${Number(value).toLocaleString(getUiLanguage() === "en" ? "en-IN" : "bn-BD", { maximumFractionDigits: 2 })}`;
const when = (value: string) => new Intl.DateTimeFormat(getUiLanguage() === "en" ? "en-GB" : "bn-BD", { dateStyle: "medium" }).format(new Date(value));
type QueuedDocument = { id: string; file: File; kind: string };

const docKinds = [["NID_FRONT", ["NID-এর সামনে", "NID front"]], ["NID_BACK", ["NID-এর পেছনে", "NID back"]], ["PHOTO", ["ভাড়াটিয়ার ছবি", "Renter photo"]], ["AGREEMENT_SCAN", ["চুক্তির কপি", "Agreement copy"]], ["OTHER", ["অন্যান্য", "Other"]]] as const;
const kindLabel = (kind: string) => { const label = docKinds.find(([k]) => k === kind)?.[1]; return label ? tr(label[0], label[1]) : kind; };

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
  const { t } = useT();
  const qc = useQueryClient();
  const { can } = useWorkspace();
  const [search, setSearch] = useState("");
  const [occupancy, setOccupancy] = useState<"all" | "active" | "none">("all");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Renter | "new" | null>(null);
  const [form, setForm] = useState<RenterInput>(emptyForm());
  const [selected, setSelected] = useState<string | null>(null);
  const [nidValue, setNidValue] = useState<string | null>(null);
  const [queuedDocuments, setQueuedDocuments] = useState<QueuedDocument[]>([]);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; name: string; type: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  const openPreview = async (renterId: string, documentId: string, name: string, mimeType: string) => {
    setPreviewLoading(documentId);
    try {
      const blob = await getRenterDocumentBlob(renterId, documentId);
      const type = blob.type || mimeType;
      setPreview({ url: URL.createObjectURL(type === blob.type ? blob : new Blob([blob], { type })), name, type });
    } catch (error) {
      toast.error(t("ডকুমেন্ট দেখা যায়নি", "Could not open document"), { description: errorText(error) });
    } finally {
      setPreviewLoading(null);
    }
  };
  const allowed = useMemo(() => new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]), []);
  const mayCreate = can("renter.create");
  const mayEdit = can("renter.edit");
  const mayDelete = can("renter.delete");
  const listQuery = useQuery({ queryKey: [...key, { search, occupancy, page }], queryFn: () => listRenters({ page, pageSize: 20, search: search || undefined, occupancy, sort: "fullName", order: "asc" }) });
  const detailQuery = useQuery({ queryKey: [...key, "detail", selected], queryFn: () => getRenter(selected!), enabled: Boolean(selected) });
  const docsQuery = useQuery({ queryKey: [...key, "documents", selected], queryFn: () => listRenterDocuments(selected!), enabled: Boolean(selected) && can("renter.view") });
  const invalidate = async () => { await qc.invalidateQueries({ queryKey: key }); };

  const save = useMutation({ mutationFn: () => editor === "new" ? createRenter(form) : updateRenter(editor!.id, form), onSuccess: async () => { toast.success(editor === "new" ? t("ভাড়াটিয়া যোগ হয়েছে", "Renter added") : t("তথ্য সংরক্ষিত হয়েছে", "Details saved")); setEditor(null); await invalidate(); }, onError: (error) => toast.error(t("তথ্য সংরক্ষণ করা যায়নি", "Could not save details"), { description: errorText(error) }) });
  const remove = useMutation({ mutationFn: deleteRenter, onSuccess: async () => { toast.success(t("ভাড়াটিয়া মুছে ফেলা হয়েছে", "Renter deleted")); setSelected(null); await invalidate(); }, onError: (error) => toast.error(t("ভাড়াটিয়াকে মুছতে পারেনি", "Could not delete renter"), { description: errorText(error) }) });
  const reveal = useMutation({ mutationFn: revealRenterNid, onSuccess: setNidValue, onError: (error) => toast.error(t("NID দেখা যায়নি", "Could not reveal NID"), { description: errorText(error) }) });
  const upload = useMutation({ mutationFn: async ({ renterId, item }: { renterId: string; item: QueuedDocument }) => { if (item.kind === "PHOTO" && !item.file.type.startsWith("image/")) throw new Error(t("Profile photo হিসেবে image file বাছুন।", "Choose an image file for the profile photo.")); const processed = item.kind === "PHOTO" ? await compressPhoto(item.file) : item.file; if (processed.size > 10 * 1024 * 1024) throw new Error(t("ফাইলটি ১০ MB-এর বেশি।", "The file is larger than 10 MB.")); return uploadRenterDocument(renterId, processed, item.kind); }, onSuccess: async (_result, { item }) => { setQueuedDocuments((current) => current.filter((entry) => entry.id !== item.id)); toast.success(t("ডকুমেন্ট আপলোড হয়েছে", "Document uploaded")); await qc.invalidateQueries({ queryKey: [...key, "documents", selected] }); }, onError: (error) => toast.error(t("ডকুমেন্ট আপলোড হয়নি", "Document upload failed"), { description: errorText(error) }) });
  const removeDoc = useMutation({ mutationFn: ({ renterId, documentId }: { renterId: string; documentId: string }) => deleteRenterDocument(renterId, documentId), onSuccess: async () => { toast.success(t("ডকুমেন্ট মুছে ফেলা হয়েছে", "Document deleted")); await qc.invalidateQueries({ queryKey: [...key, "documents", selected] }); }, onError: (error) => toast.error(t("ডকুমেন্ট মুছতে পারেনি", "Could not delete document"), { description: errorText(error) }) });

  const profilePhoto = docsQuery.data?.find((entry) => entry.kind === "PHOTO" && entry.document.mimeType.startsWith("image/"));
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setProfilePhotoUrl(null);
    if (selected && profilePhoto) {
      getRenterDocumentBlob(selected, profilePhoto.id).then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (active) setProfilePhotoUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      }).catch(() => setProfilePhotoUrl(null));
    }
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [profilePhoto?.id, selected]);

  async function uploadQueuedDocuments() {
    if (!selected) return;
    for (const item of queuedDocuments) {
      if (!allowed.has(item.file.type)) { toast.error(`${item.file.name}: ${t("এই ফাইলের ধরন সমর্থিত নয়", "this file type is not supported")}`); return; }
      try { await upload.mutateAsync({ renterId: selected, item }); }
      catch { return; }
    }
  }

  function openCreate() { setForm(emptyForm()); setEditor("new"); }
  function openEdit(renter: Renter) { setForm({ fullName: renter.fullName, phone: renter.phone, email: renter.email, addressPermanent: renter.addressPermanent, occupation: renter.occupation, emergencyName: renter.emergencyName, emergencyPhone: renter.emergencyPhone, notes: renter.notes }); setEditor(renter); }
  function submit(event: FormEvent) { event.preventDefault(); save.mutate(); }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground">WORKSPACE</p><h1 className="mt-1 font-brand text-3xl">{t("ভাড়াটিয়া", "Renters")}</h1><p className="mt-1 text-sm text-muted-foreground">{t("ভাড়াটিয়ার প্রোফাইল, চুক্তি ও পরিচয়পত্র এক জায়গায় রাখুন।", "Keep renter profiles, agreements and ID documents in one place.")}</p></div>{mayCreate ? <Button onClick={openCreate}><Plus /> {t("ভাড়াটিয়া যোগ করুন", "Add renter")}</Button> : null}</header>
    <Card><CardHeader className="pb-3"><CardTitle className="text-base">{t("ভাড়াটিয়ার তালিকা", "Renter list")}</CardTitle><CardDescription>{t("চলমান চুক্তি ও বকেয়াসহ workspace-এর ভাড়াটিয়া খুঁজুন।", "Find renters in this workspace, with active agreements and dues.")}</CardDescription><div className="grid gap-2 pt-2 sm:grid-cols-[1fr_200px]"><div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input className="pl-9" placeholder={t("নাম, ফোন বা ইমেইল দিয়ে খুঁজুন", "Search by name, phone or email")} value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} /></div><NativeSelect aria-label={t("চুক্তির অবস্থা", "Agreement status")} value={occupancy} onChange={(e) => { setPage(1); setOccupancy(e.target.value as typeof occupancy); }}><option value="all">{t("সব ভাড়াটিয়া", "All renters")}</option><option value="active">{t("চলমান চুক্তি আছে", "Has active agreement")}</option><option value="none">{t("চলমান চুক্তি নেই", "No active agreement")}</option></NativeSelect></div></CardHeader><CardContent className="p-0">
      {listQuery.isLoading ? <p className="p-8 text-center text-sm text-muted-foreground">{t("তালিকা আনা হচ্ছে…", "Loading list…")}</p> : listQuery.isError ? <p role="alert" className="p-8 text-center text-sm text-destructive">{t("তালিকা আনা যায়নি।", "Could not load the list.")} {errorText(listQuery.error)}</p> : !listQuery.data?.data.length ? <div className="p-10 text-center"><UsersRound className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 font-medium">{t("কোনো ভাড়াটিয়া পাওয়া যায়নি", "No renters found")}</p><p className="mt-1 text-sm text-muted-foreground">{t("নতুন ভাড়াটিয়া যোগ করুন অথবা search বদলান।", "Add a new renter or change your search.")}</p>{mayCreate ? <Button className="mt-4" variant="outline" onClick={openCreate}><Plus /> {t("ভাড়াটিয়া যোগ করুন", "Add renter")}</Button> : null}</div> : <><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-5 py-3 font-medium">{t("নাম", "Name")}</th><th className="px-4 py-3 font-medium">{t("ফোন", "Phone")}</th><th className="px-4 py-3 font-medium">{t("বর্তমান স্পেস", "Current space")}</th><th className="px-4 py-3 text-right font-medium">{t("বকেয়া", "Due")}</th><th className="px-5 py-3 text-right font-medium">{t("প্রোফাইল", "Profile")}</th></tr></thead><tbody>{listQuery.data.data.map((renter) => <tr key={renter.id} className="border-t border-border hover:bg-muted/20"><td className="px-5 py-3"><p className="font-medium">{renter.fullName}</p><p className="text-xs text-muted-foreground">{renter.email || (renter.nidLast4 ? `NID •••• ${renter.nidLast4}` : t("ইমেইল নেই", "No email"))}</p></td><td className="px-4 py-3">{renter.phone}</td><td className="px-4 py-3">{renter.activeSpaces?.length ? renter.activeSpaces.map((space) => <span key={space.id} className="mr-1 inline-flex rounded-full bg-secondary px-2 py-0.5 text-xs">{space.property.name} · {space.code}</span>) : <span className="text-muted-foreground">{t("চলমান চুক্তি নেই", "No active agreement")}</span>}</td><td className="px-4 py-3 text-right tabular-nums">{money(renter.outstanding)}</td><td className="px-5 py-3 text-right"><Button size="sm" variant="outline" onClick={() => { setSelected(renter.id); setNidValue(null); }}>{t("প্রোফাইল খুলুন", "Open profile")}</Button></td></tr>)}</tbody></table></div><footer className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground"><span>{t("মোট", "Total")} {listQuery.data.meta.total.toLocaleString(getUiLanguage() === "en" ? "en-IN" : "bn-BD")}{t(" জন", "")}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={!listQuery.data.meta.hasPreviousPage} onClick={() => setPage((p) => p - 1)}>{t("আগের", "Previous")}</Button><span className="px-2 py-2">{page} / {Math.max(1, listQuery.data.meta.totalPages)}</span><Button size="sm" variant="outline" disabled={!listQuery.data.meta.hasNextPage} onClick={() => setPage((p) => p + 1)}>{t("পরের", "Next")}</Button></div></footer></>}
    </CardContent></Card>

    <Dialog open={editor !== null} onOpenChange={(open) => { if (!open && !save.isPending) setEditor(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{editor === "new" ? t("নতুন ভাড়াটিয়া", "New renter") : t("ভাড়াটিয়ার তথ্য সম্পাদনা", "Edit renter details")}</DialogTitle><DialogDescription>{t("যোগাযোগের তথ্য এবং প্রয়োজনীয় পরিচয় তথ্য দিন। NID এনক্রিপ্ট করে রাখা হবে।", "Enter contact details and required identity information. The NID is stored encrypted.")}</DialogDescription></DialogHeader><form id="renter-form" className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
      <label className="space-y-1.5 text-sm">{t("পূর্ণ নাম", "Full name")} <span className="text-destructive">*</span><Input required minLength={2} maxLength={160} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
      <label className="space-y-1.5 text-sm">{t("মোবাইল নম্বর", "Mobile number")} <span className="text-destructive">*</span><Input required value={form.phone} placeholder="01712345678" onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
      <label className="space-y-1.5 text-sm">{t("ইমেইল", "Email")}<Input type="email" value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm">NID<Input inputMode="numeric" placeholder={editor === "new" ? t("১০, ১৩ বা ১৭ সংখ্যা", "10, 13 or 17 digits") : t("খালি রাখলে বর্তমান NID থাকবে", "Leave empty to keep the current NID")} value={form.nid ?? ""} onChange={(e) => setForm({ ...form, nid: e.target.value || (editor === "new" ? null : undefined) })} />{editor && editor !== "new" && editor.nidLast4 ? <button type="button" className="text-xs text-destructive underline" onClick={() => setForm({ ...form, nid: null })}>{t("সংরক্ষিত NID মুছুন", "Remove saved NID")}</button> : null}</label>
      <label className="space-y-1.5 text-sm">{t("পেশা", "Occupation")}<Input value={form.occupation ?? ""} onChange={(e) => setForm({ ...form, occupation: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm">{t("জরুরি যোগাযোগের নাম", "Emergency contact name")}<Input value={form.emergencyName ?? ""} onChange={(e) => setForm({ ...form, emergencyName: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm">{t("জরুরি ফোন", "Emergency phone")}<Input value={form.emergencyPhone ?? ""} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm sm:col-span-2">{t("স্থায়ী ঠিকানা", "Permanent address")}<textarea rows={2} className="w-full rounded-lg border bg-background px-3 py-2" value={form.addressPermanent ?? ""} onChange={(e) => setForm({ ...form, addressPermanent: e.target.value || null })} /></label>
      <label className="space-y-1.5 text-sm sm:col-span-2">{t("নোট", "Notes")}<textarea rows={2} className="w-full rounded-lg border bg-background px-3 py-2" value={form.notes ?? ""} onChange={(e) => setForm({ ...form, notes: e.target.value || null })} /></label>
    </form><DialogFooter><Button variant="outline" onClick={() => setEditor(null)}>{t("বাতিল", "Cancel")}</Button><Button type="submit" form="renter-form" disabled={save.isPending}>{save.isPending ? t("সংরক্ষণ হচ্ছে…", "Saving…") : t("সংরক্ষণ করুন", "Save")}</Button></DialogFooter></DialogContent></Dialog>

    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{detailQuery.data?.fullName ?? t("ভাড়াটিয়ার প্রোফাইল", "Renter profile")}</DialogTitle><DialogDescription>{t("যোগাযোগ, চুক্তি, বকেয়া ও পরিচয়পত্র", "Contact, agreements, dues and ID documents")}</DialogDescription></DialogHeader>{detailQuery.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">{t("প্রোফাইল আসছে…", "Loading profile…")}</p> : detailQuery.isError ? <p role="alert" className="py-6 text-sm text-destructive">{t("প্রোফাইল আনা যায়নি।", "Could not load the profile.")} {errorText(detailQuery.error)}</p> : detailQuery.data ? <div className="space-y-5">
      {profilePhotoUrl ? <div className="flex items-center gap-3"><img src={profilePhotoUrl} alt={`${detailQuery.data.fullName} profile`} className="size-20 rounded-full border object-cover" /><span className="text-sm text-muted-foreground">{t("ভাড়াটিয়ার প্রোফাইল ছবি", "Renter profile photo")}</span></div> : null}
      <div className="grid gap-3 sm:grid-cols-3"><Metric icon={UserRound} label={t("মোবাইল", "Mobile")} value={detailQuery.data.phone} /><Metric icon={IdCard} label="NID" value={detailQuery.data.nidLast4 ? `•••• ${detailQuery.data.nidLast4}` : t("সংরক্ষিত নেই", "Not saved")} /><Metric icon={FileText} label={t("মোট বকেয়া", "Total due")} value={money(detailQuery.data.outstanding)} /></div>
      {detailQuery.data.nidLast4 && can("renter.edit") ? <div className="flex items-center gap-3 rounded-lg border p-3 text-sm"><span className="flex-1">{t("পূর্ণ NID:", "Full NID:")} {nidValue ?? "•••••••••••••"}</span><Button size="sm" variant="outline" onClick={() => reveal.mutate(detailQuery.data!.id)} disabled={reveal.isPending}>{nidValue ? t("আবার দেখুন", "View again") : t("NID দেখুন", "Reveal NID")}</Button></div> : null}
      <section><h3 className="mb-2 text-sm font-semibold">{t("প্রোফাইল", "Profile")}</h3><div className="grid gap-2 rounded-lg border p-4 text-sm sm:grid-cols-2"><p>{t("ইমেইল:", "Email:")} {detailQuery.data.email || "—"}</p><p>{t("পেশা:", "Occupation:")} {detailQuery.data.occupation || "—"}</p><p>{t("জরুরি যোগাযোগ:", "Emergency contact:")} {detailQuery.data.emergencyName || "—"}</p><p>{t("জরুরি ফোন:", "Emergency phone:")} {detailQuery.data.emergencyPhone || "—"}</p><p className="sm:col-span-2">{t("স্থায়ী ঠিকানা:", "Permanent address:")} {detailQuery.data.addressPermanent || "—"}</p></div></section>
      <section><h3 className="mb-2 text-sm font-semibold">{t("চুক্তির ইতিহাস", "Agreement history")}</h3>{detailQuery.data.agreements.length ? <div className="space-y-2">{detailQuery.data.agreements.map((agreement) => <div key={agreement.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><div><p className="font-medium">{agreement.number} · {agreement.property.name}</p><p className="text-xs text-muted-foreground">{agreement.spaces.map((s) => s.code).join(", ")} · {when(agreement.startDate)}</p></div><span className="rounded-full bg-secondary px-2 py-1 text-xs">{agreement.status}</span></div>)}</div> : <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">{t("এখনো কোনো চুক্তি নেই।", "No agreements yet.")}</p>}</section>
      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">{t("পরিচয়পত্র ও ডকুমেন্ট", "ID & documents")}</h3><p className="text-xs text-muted-foreground">{t("PDF, JPEG, PNG, WebP · সর্বোচ্চ ১০ MB · একাধিক ফাইল বেছে নিয়ে প্রতিটির ধরন নির্ধারণ করুন", "PDF, JPEG, PNG, WebP · max 10 MB · select multiple files and set the type of each")}</p></div></div>
        {mayEdit ? <div className="mb-3 space-y-3 rounded-lg border p-3">
          <Input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => { const files = Array.from(event.target.files ?? []); setQueuedDocuments((current) => [...current, ...files.map((file) => ({ id: window.crypto.randomUUID(), file, kind: "OTHER" }))]); event.target.value = ""; }} />
          {queuedDocuments.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-2 rounded-md bg-muted/30 p-2 text-sm"><span className="min-w-40 flex-1 truncate">{item.file.name}</span><NativeSelect className="w-auto" value={item.kind} onChange={(event) => setQueuedDocuments((current) => current.map((entry) => entry.id === item.id ? { ...entry, kind: event.target.value } : entry))}>{docKinds.map(([value]) => <option key={value} value={value}>{kindLabel(value)}</option>)}</NativeSelect><Button type="button" size="icon-sm" variant="ghost" aria-label={t("তালিকা থেকে সরান", "Remove from list")} onClick={() => setQueuedDocuments((current) => current.filter((entry) => entry.id !== item.id))}><Trash2 /></Button></div>)}
          <Button type="button" size="sm" disabled={!queuedDocuments.length || upload.isPending || queuedDocuments.some((item) => !allowed.has(item.file.type) || item.file.size > 10 * 1024 * 1024 || (item.kind === "PHOTO" && !item.file.type.startsWith("image/")))} onClick={() => void uploadQueuedDocuments()}>{upload.isPending ? t("আপলোড হচ্ছে…", "Uploading…") : t(`${queuedDocuments.length ? `${queuedDocuments.length}টি ` : ""}ডকুমেন্ট আপলোড`, `Upload ${queuedDocuments.length ? `${queuedDocuments.length} ` : ""}document${queuedDocuments.length > 1 ? "s" : ""}`)}</Button>
        </div> : null}
        {docsQuery.isLoading ? <p className="text-sm text-muted-foreground">{t("ডকুমেন্ট আসছে…", "Loading documents…")}</p> : docsQuery.isError ? <p role="alert" className="text-sm text-destructive">{t("ডকুমেন্ট আনা যায়নি", "Could not load documents")}</p> : docsQuery.data?.length ? <div className="divide-y rounded-lg border">{docsQuery.data.map((entry) => <div key={entry.id} className="flex items-center gap-3 p-3 text-sm"><FileText className="size-4 text-muted-foreground" /><div className="min-w-0 flex-1"><p className="truncate font-medium">{entry.document.originalName}</p><p className="text-xs text-muted-foreground">{kindLabel(entry.kind)} · {(Number(entry.document.sizeBytes) / 1024).toFixed(0)} KB · {when(entry.createdAt)}</p></div><Button size="sm" variant="outline" disabled={previewLoading === entry.id} onClick={() => void openPreview(selected!, entry.id, entry.document.originalName, entry.document.mimeType)}><Eye className="size-4" />{previewLoading === entry.id ? t("লোড হচ্ছে…", "Loading…") : t("দেখুন", "View")}</Button><Button size="sm" variant="outline" onClick={() => downloadRenterDocument(selected!, entry.id, entry.document.originalName)}>{t("ডাউনলোড", "Download")}</Button>{mayEdit ? <Button size="icon-sm" variant="ghost" aria-label={t("ডকুমেন্ট মুছুন", "Delete document")} onClick={() => removeDoc.mutate({ renterId: selected!, documentId: entry.id })}><Trash2 /></Button> : null}</div>)}</div> : <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">{t("কোনো ডকুমেন্ট যোগ করা হয়নি।", "No documents added.")}</p>}
      </section>
      <footer className="flex flex-wrap justify-end gap-2 border-t pt-3">{can("agreement.create") && can("agreement.approve") ? <a href={`/agreements?renterId=${detailQuery.data.id}`} className="inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium text-primary hover:bg-muted">{t("নতুন জায়গা বরাদ্দ", "Allocate new space")}</a> : null}{mayEdit ? <Button variant="outline" onClick={() => openEdit(detailQuery.data!)}><Pencil /> {t("সম্পাদনা", "Edit")}</Button> : null}{mayDelete ? <Button variant="destructive" disabled={remove.isPending} onClick={() => { if (window.confirm(t("এই ভাড়াটিয়াকে মুছবেন? চুক্তি বা পেমেন্টের ইতিহাস থাকলে মুছতে পারবেন না।", "Delete this renter? You cannot delete a renter who has agreement or payment history."))) remove.mutate(detailQuery.data!.id); }}><Trash2 /> {t("মুছুন", "Delete")}</Button> : null}</footer>
    </div> : null}</DialogContent></Dialog>
    <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open) setPreview(null); }}><DialogContent className="max-h-[92vh] sm:max-w-4xl"><DialogHeader><DialogTitle className="truncate pr-6">{preview?.name}</DialogTitle><DialogDescription>{t("ডকুমেন্ট প্রিভিউ", "Document preview")}</DialogDescription></DialogHeader>
      {preview ? preview.type.startsWith("image/") ? <div className="flex max-h-[75vh] justify-center overflow-auto rounded-lg border bg-muted/20 p-2"><img src={preview.url} alt={preview.name} className="max-h-[72vh] w-auto object-contain" /></div>
        : preview.type === "application/pdf" ? <iframe src={preview.url} title={preview.name} className="h-[75vh] w-full rounded-lg border" />
        : <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{t("এই ফাইলের প্রিভিউ দেখানো যাচ্ছে না। ডাউনলোড করে দেখুন।", "Preview is not available for this file. Download it to view.")}</p> : null}
    </DialogContent></Dialog>
  </div>;
}

function Metric({ icon: Icon, label, value }: { icon: typeof UserRound; label: string; value: string }) {
  return <Card className="gap-0"><CardContent className="p-3"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="size-4" />{label}</div><p className="mt-1 font-semibold">{value}</p></CardContent></Card>;
}
