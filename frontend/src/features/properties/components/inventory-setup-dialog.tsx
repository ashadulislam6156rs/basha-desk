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

type InventoryLine = { templateId: string; floorId: string; prefix: string; suffixMode: "number" | "letter"; shopName: string; spaceName: string; count: string; start: string; padding: string; area: string; rent: string };
const newLine = (): InventoryLine => ({ templateId: "", floorId: "", prefix: "", suffixMode: "number", shopName: "", spaceName: "", count: "1", start: "1", padding: "2", area: "", rent: "" });
const prefixFor = (template?: SpaceTypeTemplate, floorLevel?: number, spaceName = "") => {
  if (!template || floorLevel === undefined) return "";
  if (template.type === "FLAT" && floorLevel > 0) return `${floorLevel}`;
  const floor = floorLevel < 0 ? `B${Math.abs(floorLevel)}` : floorLevel === 0 ? "G" : String(floorLevel);
  const otherCode = spaceName.trim().split(/\s+/).map((word) => word[0]).join("").replace(/[^\p{L}\p{N}]/gu, "").toLocaleUpperCase() || template.code;
  const kind = template.type === "SHOP" ? "SP" : template.type === "PARKING" ? "PR" : template.type === "ROOM" ? "SR" : template.type === "FLAT" ? "FL" : template.type === "SEAT" ? "ST" : template.type === "OTHER" ? otherCode : template.code;
  return `${floor}-${kind}-`;
};
const numberSuffix = (value: number, padding: number) => String(value).padStart(padding, "0");
const letterSuffix = (value: number) => { let index = value; let result = ""; do { result = String.fromCharCode(65 + (index % 26)) + result; index = Math.floor(index / 26) - 1; } while (index >= 0); return result; };
const suffixFor = (line: InventoryLine, value: number) => line.suffixMode === "letter" ? letterSuffix(value) : numberSuffix(value, Number(line.padding) || 2);

export function InventorySetupDialog({ open, onOpenChange, propertyId, buildings }: { open: boolean; onOpenChange: (open: boolean) => void; propertyId: string; buildings: Building[] }) {
  const qc = useQueryClient();
  const templates = useQuery({ queryKey: ["workspace", "space-types"], queryFn: listSpaceTypeTemplates, enabled: open });
  const [pickedBuildingId, setBuildingId] = useState("");
  const [lines, setLines] = useState<InventoryLine[]>([newLine()]);
  // এক সম্পত্তি = এক ভবন: একটাই building হলে সেটাই, বাছাই লাগে না
  const buildingId = pickedBuildingId || (buildings.length === 1 ? buildings[0].id : "");
  const building = buildings.find((item) => item.id === buildingId);
  const hasFloors = buildings.some((item) => item.floorsByBuilding.length > 0);
  const save = useMutation({ mutationFn: () => {
    if (!buildingId) throw new Error("একটি ভবন বেছে নিন।");
    const activeTemplates = new Map((templates.data ?? []).filter((item) => item.isActive).map((item) => [item.id, item]));
    const entries = lines.map((line) => {
      const template = activeTemplates.get(line.templateId);
      if (!template) throw new Error("প্রতিটি row-এর জায়গার ধরন বেছে নিন।");
      if (!line.prefix.trim()) throw new Error("প্রতিটি row-এর code prefix লিখুন।");
      return { spaceTypeTemplateId: template.id, floorId: line.floorId || null, codePrefix: line.prefix.trim(), count: Number(line.count), startNumber: Number(line.start), padding: Number(line.padding), suffixMode: line.suffixMode, ...(template.type === "SHOP" && line.shopName.trim() ? { shopName: line.shopName.trim() } : {}), ...(template.type === "OTHER" && line.spaceName.trim() ? { spaceName: line.spaceName.trim() } : {}), ...(line.area ? { areaSqft: Number(line.area) } : {}), ...(line.rent ? { defaultRent: Number(line.rent) } : {}) };
    });
    return bulkCreateSpaces({ propertyId, buildingId, entries });
  }, onSuccess: async (result) => { toast.success(`${result.created}টি জায়গা যোগ হয়েছে`); setLines([newLine()]); setBuildingId(""); onOpenChange(false); await Promise.all([qc.invalidateQueries({ queryKey: queryKeys.properties.detail(propertyId) }), qc.invalidateQueries({ queryKey: queryKeys.spaces.all }), qc.invalidateQueries({ queryKey: queryKeys.dashboard.all })]); }, onError: (error) => toast.error("জায়গাগুলো যোগ করা যায়নি", { description: error instanceof Error ? error.message : "Code আগে থেকে আছে কি না পরীক্ষা করুন।" }) });
  const availableTemplates = (templates.data ?? []).filter((template) => template.isActive);
  const setLine = (index: number, update: Partial<InventoryLine>) => setLines((current) => current.map((line, row) => row === index ? { ...line, ...update } : line));

  return <Dialog open={open} onOpenChange={(next) => { if (!save.isPending) onOpenChange(next); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl"><DialogHeader><DialogTitle>একসাথে জায়গা setup</DialogTitle><DialogDescription>প্রতি তলার জন্য একটি row দিন: কোন ধরনের জায়গা, কয়টা। Size ও ভাড়া পরে যোগ করা যাবে।</DialogDescription></DialogHeader>
    {!hasFloors ? <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">আগে &quot;তলা সাজান&quot; দিয়ে ভবনের তলাগুলো তৈরি করুন (উপরের তলা, নিচতলা, বেসমেন্ট)। তারপর এখানে প্রতি তলার জায়গা একসাথে বানাতে পারবেন।</p> : <div className="space-y-4">{buildings.length > 1 && <FormField id="inventory-building" label="ভবন" required><NativeSelect id="inventory-building" value={buildingId} onChange={(event) => { setBuildingId(event.target.value); setLines((current) => current.map((line) => ({ ...line, floorId: "" }))); }}><option value="">ভবন বাছুন</option>{buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></FormField>}
      <div className="space-y-3">{lines.map((line, index) => { const type = availableTemplates.find((item) => item.id === line.templateId); const floors = [...(building?.floorsByBuilding ?? [])].sort((a, b) => b.level - a.level); return <div key={index} className="grid gap-3 rounded-xl border p-4 md:grid-cols-4"><FormField id={`inventory-type-${index}`} label="জায়গার ধরন" required><NativeSelect value={line.templateId} onChange={(event) => { const next = availableTemplates.find((item) => item.id === event.target.value); setLine(index, { templateId: event.target.value, prefix: prefixFor(next, floors.find((floor) => floor.id === line.floorId)?.level, line.spaceName), suffixMode: next?.type === "FLAT" ? "letter" : "number", start: next?.type === "FLAT" ? "0" : "1", shopName: next?.type === "SHOP" ? line.shopName : "", spaceName: next?.type === "OTHER" ? line.spaceName : "", rent: next && Number(next.defaultRent) > 0 ? String(next.defaultRent) : "" }); }}><option value="">ধরন বাছুন</option>{availableTemplates.map((template) => <option key={template.id} value={template.id}>{template.nameBn} / {template.nameEn}</option>)}</NativeSelect></FormField><FormField id={`inventory-floor-${index}`} label="Floor / Location"><NativeSelect value={line.floorId} onChange={(event) => { const floorId = event.target.value; setLine(index, { floorId, ...(type ? { prefix: prefixFor(type, floors.find((floor) => floor.id === floorId)?.level, line.spaceName) } : {}) }); }}><option value="">Floor পরে দেব</option>{floors.map((floor) => <option key={floor.id} value={floor.id}>{floorName(floor)}</option>)}</NativeSelect></FormField><FormField id={`inventory-prefix-${index}`} label="Code prefix" required><Input value={line.prefix} onChange={(event) => setLine(index, { prefix: event.target.value })} placeholder={type?.type === "PARKING" ? "P-G0-" : "F-"} /></FormField>{type?.type === "SHOP" && <FormField id={`inventory-shop-name-${index}`} label="দোকানের নাম · ঐচ্ছিক"><Input value={line.shopName} onChange={(event) => setLine(index, { shopName: event.target.value })} maxLength={200} placeholder="যেমন: রহমান স্টোর" /></FormField>}{type?.type === "OTHER" && <FormField id={`inventory-space-name-${index}`} label="জায়গার নাম · ঐচ্ছিক"><Input value={line.spaceName} onChange={(event) => { const spaceName = event.target.value; setLine(index, { spaceName, prefix: prefixFor(type, floors.find((floor) => floor.id === line.floorId)?.level, spaceName) }); }} maxLength={200} placeholder="যেমন: Store Room" /></FormField>}<FormField id={`inventory-count-${index}`} label="সংখ্যা" required><Input type="number" min="1" max="200" value={line.count} onChange={(event) => setLine(index, { count: event.target.value })} /></FormField><FormField id={`inventory-start-${index}`} label="শুরুর নম্বর"><Input type="number" min="0" value={line.start} onChange={(event) => setLine(index, { start: event.target.value })} /></FormField><FormField id={`inventory-padding-${index}`} label="নম্বরের digit"><Input type="number" min="1" max="6" value={line.padding} onChange={(event) => setLine(index, { padding: event.target.value })} /></FormField><FormField id={`inventory-size-${index}`} label="প্রতি জায়গার size (sq ft) · ঐচ্ছিক"><Input type="number" min="1" step="0.01" value={line.area} onChange={(event) => setLine(index, { area: event.target.value })} placeholder="পরে দেব" /></FormField><FormField id={`inventory-rent-${index}`} label="মাসিক ভাড়া · ঐচ্ছিক"><Input type="number" min="0" step="0.01" value={line.rent} onChange={(event) => setLine(index, { rent: event.target.value })} placeholder={type ? `ধরনের default ৳${type.defaultRent}` : "পরে দেব"} /></FormField><div className="flex items-end justify-end"><Button type="button" variant="ghost" size="icon" aria-label="এই row মুছুন" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, row) => row !== index))}><Trash2 /></Button></div><p className="md:col-span-4 text-xs text-muted-foreground">Code preview: {line.prefix || "PREFIX"}{suffixFor(line, Math.max(0, Number(line.start) || 0))} – {line.prefix || "PREFIX"}{suffixFor(line, Math.max(0, (Number(line.start) || 0) + (Number(line.count) || 1) - 1))}</p></div>; })}</div>
      <Button type="button" variant="outline" onClick={() => setLines((current) => [...current, newLine()])} disabled={lines.length >= 30}><Plus /> আরেক ধরন/floor যোগ করুন</Button>
    </div>}
    <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>বন্ধ করুন</Button>{hasFloors ? <Button onClick={() => save.mutate()} disabled={save.isPending || !buildingId || templates.isLoading || lines.some((line) => !line.templateId || !line.count || Number(line.count) < 1)}>{save.isPending ? "তৈরি হচ্ছে…" : "জায়গাগুলো তৈরি করুন"}</Button> : null}</DialogFooter>
  </DialogContent></Dialog>;
}
