"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, NativeSelect } from "@/components/common/form-field";
import { floorName, listSpaceTypeTemplates, bulkCreateSpaces, type SpaceTypeTemplate } from "@/features/spaces/api/spaces.api";
import type { Building } from "../api/properties.api";
import { queryKeys } from "@/lib/query/query-keys";

type InventoryLine = { templateId: string; floorId: string; prefix: string; count: string; start: string; padding: string; area: string; rent: string };
const newLine = (): InventoryLine => ({ templateId: "", floorId: "", prefix: "", count: "1", start: "1", padding: "2", area: "", rent: "" });
const prefixFor = (template?: SpaceTypeTemplate) => template?.type === "FLAT" ? "F-" : template?.type === "SHOP" ? "S-" : template?.type === "PARKING" ? "P-" : template ? `${template.code}-` : "";

export function InventorySetupDialog({ open, onOpenChange, propertyId, buildings }: { open: boolean; onOpenChange: (open: boolean) => void; propertyId: string; buildings: Building[] }) {
  const qc = useQueryClient();
  const templates = useQuery({ queryKey: ["workspace", "space-types"], queryFn: listSpaceTypeTemplates, enabled: open });
  const [buildingId, setBuildingId] = useState("");
  const [lines, setLines] = useState<InventoryLine[]>([newLine()]);
  const building = buildings.find((item) => item.id === buildingId);
  const save = useMutation({ mutationFn: () => {
    if (!buildingId) throw new Error("একটি building বেছে নিন।");
    const activeTemplates = new Map((templates.data ?? []).filter((item) => item.isActive).map((item) => [item.id, item]));
    const entries = lines.map((line) => {
      const template = activeTemplates.get(line.templateId);
      if (!template) throw new Error("প্রতিটি row-এর জায়গার ধরন বেছে নিন।");
      if (!line.prefix.trim()) throw new Error("প্রতিটি row-এর code prefix লিখুন।");
      return { spaceTypeTemplateId: template.id, floorId: line.floorId || null, codePrefix: line.prefix.trim(), count: Number(line.count), startNumber: Number(line.start), padding: Number(line.padding), ...(line.area ? { areaSqft: Number(line.area) } : {}), ...(line.rent ? { defaultRent: Number(line.rent) } : {}) };
    });
    return bulkCreateSpaces({ propertyId, buildingId, entries });
  }, onSuccess: async (result) => { toast.success(`${result.created}টি জায়গা যোগ হয়েছে`); setLines([newLine()]); setBuildingId(""); onOpenChange(false); await Promise.all([qc.invalidateQueries({ queryKey: queryKeys.properties.detail(propertyId) }), qc.invalidateQueries({ queryKey: queryKeys.spaces.all }), qc.invalidateQueries({ queryKey: queryKeys.dashboard.all })]); }, onError: (error) => toast.error("জায়গাগুলো যোগ করা যায়নি", { description: error instanceof Error ? error.message : "Code আগে থেকে আছে কি না পরীক্ষা করুন।" }) });
  const availableTemplates = (templates.data ?? []).filter((template) => template.isActive);
  const setLine = (index: number, update: Partial<InventoryLine>) => setLines((current) => current.map((line, row) => row === index ? { ...line, ...update } : line));

  return <Dialog open={open} onOpenChange={(next) => { if (!save.isPending) onOpenChange(next); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl"><DialogHeader><DialogTitle>Building inventory setup</DialogTitle><DialogDescription>একটি building-এ floor অনুযায়ী Flat, Shop, Parking slot বা custom space একসাথে তৈরি করুন। Size ও rent পরে যোগ করা যাবে।</DialogDescription></DialogHeader>
    {buildings.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">আগে building ও floor তৈরি করুন। Building যোগ করার সময় একাধিক floor একসাথে তৈরি করা যাবে।</p> : <div className="space-y-4"><FormField id="inventory-building" label="Building" required><NativeSelect id="inventory-building" value={buildingId} onChange={(event) => { setBuildingId(event.target.value); setLines((current) => current.map((line) => ({ ...line, floorId: "" }))); }}><option value="">Building বাছুন</option>{buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></FormField>
      <div className="space-y-3">{lines.map((line, index) => { const type = availableTemplates.find((item) => item.id === line.templateId); const floors = [...(building?.floorsByBuilding ?? [])].sort((a, b) => b.level - a.level); return <div key={index} className="grid gap-3 rounded-xl border p-4 md:grid-cols-4"><FormField id={`inventory-type-${index}`} label="জায়গার ধরন" required><NativeSelect value={line.templateId} onChange={(event) => { const next = availableTemplates.find((item) => item.id === event.target.value); setLine(index, { templateId: event.target.value, prefix: prefixFor(next), rent: next && Number(next.defaultRent) > 0 ? String(next.defaultRent) : "" }); }}><option value="">ধরন বাছুন</option>{availableTemplates.map((template) => <option key={template.id} value={template.id}>{template.nameBn} / {template.nameEn}</option>)}</NativeSelect></FormField><FormField id={`inventory-floor-${index}`} label="Floor / Location"><NativeSelect value={line.floorId} onChange={(event) => setLine(index, { floorId: event.target.value })}><option value="">Floor পরে দেব</option>{floors.map((floor) => <option key={floor.id} value={floor.id}>{floorName(floor)}</option>)}</NativeSelect></FormField><FormField id={`inventory-prefix-${index}`} label="Code prefix" required><Input value={line.prefix} onChange={(event) => setLine(index, { prefix: event.target.value })} placeholder={type?.type === "PARKING" ? "P-G0-" : "F-"} /></FormField><FormField id={`inventory-count-${index}`} label="সংখ্যা" required><Input type="number" min="1" max="200" value={line.count} onChange={(event) => setLine(index, { count: event.target.value })} /></FormField><FormField id={`inventory-start-${index}`} label="শুরুর নম্বর"><Input type="number" min="0" value={line.start} onChange={(event) => setLine(index, { start: event.target.value })} /></FormField><FormField id={`inventory-padding-${index}`} label="নম্বরের digit"><Input type="number" min="1" max="6" value={line.padding} onChange={(event) => setLine(index, { padding: event.target.value })} /></FormField><FormField id={`inventory-size-${index}`} label="প্রতি জায়গার size (sq ft) · ঐচ্ছিক"><Input type="number" min="1" step="0.01" value={line.area} onChange={(event) => setLine(index, { area: event.target.value })} placeholder="পরে দেব" /></FormField><FormField id={`inventory-rent-${index}`} label="মাসিক ভাড়া · ঐচ্ছিক"><Input type="number" min="0" step="0.01" value={line.rent} onChange={(event) => setLine(index, { rent: event.target.value })} placeholder={type ? `ধরনের default ৳${type.defaultRent}` : "পরে দেব"} /></FormField><div className="flex items-end justify-end"><Button type="button" variant="ghost" size="icon" aria-label="এই row মুছুন" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, row) => row !== index))}><Trash2 /></Button></div><p className="md:col-span-4 text-xs text-muted-foreground">Code preview: {line.prefix || "PREFIX"}{String(Math.max(0, Number(line.start) || 0)).padStart(Number(line.padding) || 2, "0")} – {line.prefix || "PREFIX"}{String(Math.max(0, (Number(line.start) || 0) + (Number(line.count) || 1) - 1)).padStart(Number(line.padding) || 2, "0")}</p></div>; })}</div>
      <Button type="button" variant="outline" onClick={() => setLines((current) => [...current, newLine()])} disabled={lines.length >= 30}><Plus /> আরেক ধরন/floor যোগ করুন</Button>
    </div>}
    <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>বন্ধ করুন</Button>{buildings.length ? <Button onClick={() => save.mutate()} disabled={save.isPending || !buildingId || templates.isLoading || lines.some((line) => !line.templateId || !line.count || Number(line.count) < 1)}>{save.isPending ? "তৈরি হচ্ছে…" : "জায়গাগুলো তৈরি করুন"}</Button> : null}</DialogFooter>
  </DialogContent></Dialog>;
}
