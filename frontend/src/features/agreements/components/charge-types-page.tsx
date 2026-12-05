"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Pencil, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/api-error";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { createChargeType, deleteChargeType, listChargeTypes, updateChargeType, type ChargeType } from "../api/agreements.api";

const errorMessage = (error: unknown) => error instanceof ApiError ? error.message : "আবার চেষ্টা করুন।";
const systemChargeCodes = new Set(["RENT", "PARKING"]);
const protectedChargeCodes = new Set(["RENT", "PARKING", "ELECTRICITY", "GAS", "LATE_FEE", "OTHER", "SERVICE_CHARGE", "WATER"]);

export function ChargeTypesPage() {
  const { can } = useWorkspace();
  const client = useQueryClient();
  const [code, setCode] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBn, setEditBn] = useState("");
  const [editEn, setEditEn] = useState("");
  const query = useQuery({ queryKey: ["charge-types"], queryFn: listChargeTypes, enabled: can("agreement.view") });
  const refresh = () => client.invalidateQueries({ queryKey: ["charge-types"] });
  const create = useMutation({
    mutationFn: () => createChargeType({ code, nameBn, nameEn }),
    onSuccess: async () => { toast.success("চার্জের ধরন যোগ হয়েছে"); setCode(""); setNameBn(""); setNameEn(""); await refresh(); },
    onError: (error) => toast.error("চার্জ যোগ হয়নি", { description: errorMessage(error) }),
  });
  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: { nameBn?: string; nameEn?: string; isActive?: boolean } }) => updateChargeType(id, input),
    onSuccess: async () => { toast.success("চার্জের ধরন সংরক্ষিত হয়েছে"); setEditingId(null); await refresh(); },
    onError: (error) => toast.error("পরিবর্তন সংরক্ষিত হয়নি", { description: errorMessage(error) }),
  });
  const remove = useMutation({
    mutationFn: deleteChargeType,
    onSuccess: async () => { toast.success("চার্জের ধরন মুছে ফেলা হয়েছে"); await refresh(); },
    onError: (error) => toast.error("চার্জ মুছতে পারেনি", { description: errorMessage(error) }),
  });
  const mayManage = can("settings.edit");
  const managedChargeTypes = query.data?.filter((item) => !systemChargeCodes.has(item.code)) ?? [];

  function beginEdit(item: ChargeType) {
    setEditingId(item.id);
    setEditBn(item.nameBn);
    setEditEn(item.nameEn);
  }

  return <div className="space-y-6">
    <header><h1 className="text-2xl font-semibold">চার্জের ধরন</h1><p className="mt-1 text-sm text-muted-foreground">ভাড়া, ইউটিলিটি বিল, service charge এবং invoice-এ ব্যবহৃত অন্যান্য চার্জ পরিচালনা করুন।</p></header>

    {mayManage ? <Card><CardHeader><CardTitle className="text-base">নতুন চার্জের ধরন</CardTitle><CardDescription>যেমন: WASA, ময়লা বিল বা জেনারেটর চার্জ। Code একবার তৈরি হলে বদলানো যাবে না।</CardDescription></CardHeader><CardContent>
      <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
        <FormField id="charge-code" label="Code" required hint="ইংরেজি অক্ষর দিয়ে শুরু; যেমন WASA, WASTE_FEE"><Input id="charge-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))} minLength={2} maxLength={30} required /></FormField>
        <FormField id="charge-name-bn" label="বাংলা নাম" required><Input id="charge-name-bn" value={nameBn} onChange={(event) => setNameBn(event.target.value)} maxLength={80} required /></FormField>
        <FormField id="charge-name-en" label="English name" required><Input id="charge-name-en" value={nameEn} onChange={(event) => setNameEn(event.target.value)} maxLength={80} required /></FormField>
        <div className="flex items-end"><Button type="submit" disabled={create.isPending}><Plus /> যোগ করুন</Button></div>
      </form>
    </CardContent></Card> : null}

    <Card><CardHeader><CardTitle className="text-base">সব চার্জের ধরন</CardTitle><CardDescription>নিষ্ক্রিয় করলে পুরোনো invoice history থাকবে, তবে নতুন চুক্তিতে ধরনটি বেছে নেওয়া যাবে না।</CardDescription></CardHeader><CardContent className="p-0">
      {query.isLoading ? <p className="p-6 text-sm text-muted-foreground">চার্জের তালিকা আসছে…</p> : query.isError ? <p role="alert" className="p-6 text-sm text-destructive">চার্জের তালিকা আনা যায়নি। {errorMessage(query.error)}</p> : managedChargeTypes.length ? <div className="divide-y">{managedChargeTypes.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-40 flex-1">
          {editingId === item.id ? <div className="grid gap-2 sm:grid-cols-2"><Input aria-label="বাংলা নাম" value={editBn} onChange={(event) => setEditBn(event.target.value)} maxLength={80} /><Input aria-label="English name" value={editEn} onChange={(event) => setEditEn(event.target.value)} maxLength={80} /></div> : <><p className="font-medium">{item.nameBn} / {item.nameEn}</p><p className="text-xs text-muted-foreground">{item.code}</p></>}
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs ${item.isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{item.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}</span>
        {mayManage ? <div className="flex gap-2">{editingId === item.id ? <><Button size="sm" onClick={() => update.mutate({ id: item.id, input: { nameBn: editBn, nameEn: editEn } })} disabled={update.isPending || !editBn.trim() || !editEn.trim()}><Save /> সংরক্ষণ</Button><Button size="sm" variant="outline" onClick={() => setEditingId(null)}>বাতিল</Button></> : <><Button size="sm" variant="outline" onClick={() => beginEdit(item)}><Pencil /> সম্পাদনা</Button><Button size="sm" variant="outline" onClick={() => update.mutate({ id: item.id, input: { isActive: !item.isActive } })} disabled={update.isPending}>{item.isActive ? <><Ban /> নিষ্ক্রিয় করুন</> : <><RotateCcw /> আবার চালু</>}</Button>{!protectedChargeCodes.has(item.code) ? <Button size="sm" variant="destructive" onClick={() => { if (window.confirm(`“${item.nameBn}” স্থায়ীভাবে মুছবেন? আগে কোনো চুক্তি বা invoice-এ ব্যবহার হয়ে থাকলে মুছবে না; সেক্ষেত্রে নিষ্ক্রিয় করুন।`)) remove.mutate(item.id); }} disabled={remove.isPending}><Trash2 /> মুছুন</Button> : null}</>}</div> : null}
      </div>)}</div> : <p className="p-8 text-center text-sm text-muted-foreground">কোনো চার্জের ধরন যোগ করা হয়নি।</p>}
    </CardContent></Card>
  </div>;
}
