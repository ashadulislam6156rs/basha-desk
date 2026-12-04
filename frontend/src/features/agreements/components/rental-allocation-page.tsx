"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, FileText, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { Money } from "@/components/common/money";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, NativeSelect } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { listProperties } from "@/features/properties/api/properties.api";
import { listRenters } from "@/features/workspace/api/renters.api";
import { listSpaces, spaceLabel, type Space } from "@/features/spaces/api/spaces.api";
import { errorMessage } from "@/lib/api/error-messages";
import { formatDate } from "@/lib/format";
import { queryKeys } from "@/lib/query/query-keys";
import { bookAgreement, listAgreements } from "../api/agreements.api";

const agreementsKey = ["workspace", "agreements"] as const;
const localDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export function RentalAllocationPage() {
  const { can } = useWorkspace();
  const qc = useQueryClient();
  const [propertyId, setPropertyId] = useState("");
  const [renterId, setRenterId] = useState("");
  const [startDate, setStartDate] = useState(localDate);
  const [billingDay, setBillingDay] = useState("1");
  const [deposit, setDeposit] = useState("0");
  const [notes, setNotes] = useState("");
  const [selectedRents, setSelectedRents] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  useEffect(() => {
    const renterFromProfile = new URLSearchParams(window.location.search).get("renterId");
    if (renterFromProfile) setRenterId(renterFromProfile);
  }, []);
  const properties = useQuery({ queryKey: ["properties", "rental-options"], queryFn: () => listProperties({ pageSize: 100, sort: "name", order: "asc", status: "active" }), enabled: can("property.view") });
  const renters = useQuery({ queryKey: ["workspace", "renters", "rental-options"], queryFn: () => listRenters({ page: 1, pageSize: 100, sort: "fullName", order: "asc", occupancy: "all" }), enabled: can("renter.view") });
  const spaces = useQuery({ queryKey: ["spaces", "available-for-booking", propertyId], queryFn: () => listSpaces({ propertyId, status: "VACANT", page: 1, pageSize: 100, sort: "code", order: "asc" }), enabled: Boolean(propertyId) });
  const agreements = useQuery({ queryKey: agreementsKey, queryFn: () => listAgreements({ page: 1, pageSize: 100 }), enabled: can("agreement.view") });
  const available = (spaces.data?.data ?? []).filter((space) => !space.isArchived);
  const filtered = available.filter((space) => `${space.code} ${space.spaceTypeTemplate?.nameBn ?? space.type} ${space.building?.name ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const total = useMemo(() => Object.entries(selectedRents).reduce((sum, [spaceId, amount]) => sum + (spaceId && amount.trim() ? Number(amount) || 0 : 0), 0), [selectedRents]);
  const booking = useMutation({ mutationFn: () => {
    const chosen = Object.entries(selectedRents).filter(([spaceId]) => spaceId).map(([spaceId, rentAmount]) => ({ spaceId, rentAmount: Number(rentAmount) }));
    if (!renterId || !propertyId || chosen.length === 0) throw new Error("ভাড়াটিয়া ও অন্তত একটি জায়গা বেছে নিন।");
    if (chosen.some((line) => !Number.isFinite(line.rentAmount) || line.rentAmount < 0)) throw new Error("প্রতিটি জায়গার বৈধ ভাড়া দিন।");
    return bookAgreement({ renterId, spaces: chosen, startDate, billingDay: Number(billingDay), dueDays: 7, securityDeposit: Number(deposit || 0), notes: notes.trim() || null });
  }, onSuccess: async (agreement) => { toast.success(`ভাড়া বরাদ্দ হয়েছে · ${agreement.number}`); setSelectedRents({}); setNotes(""); setDeposit("0"); await Promise.all([qc.invalidateQueries({ queryKey: agreementsKey }), qc.invalidateQueries({ queryKey: ["spaces"] }), qc.invalidateQueries({ queryKey: ["workspace", "renters"] }), qc.invalidateQueries({ queryKey: queryKeys.dashboard.all })]); }, onError: (error) => toast.error("বরাদ্দ সম্পন্ন হয়নি", { description: errorMessage(error) }) });
  const canBook = can("agreement.create") && can("agreement.approve");

  return <div className="space-y-6"><PageHeader title="ভাড়া বরাদ্দ ও চুক্তি" description="একজন ভাড়াটিয়ার জন্য এক বা একাধিক Flat, Shop, Parking slot বা অন্য জায়গা বরাদ্দ করুন। পরে একই ভাড়াটিয়ার জন্য নতুন বরাদ্দ করা যাবে।" actions={canBook ? <Button onClick={() => document.getElementById("rental-renter")?.focus()}><Plus /> নতুন বরাদ্দ</Button> : null} />
    {canBook ? <Card><CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="size-5" /> নতুন ভাড়া বরাদ্দ</CardTitle><CardDescription>Confirm করলে নির্বাচিত খালি জায়গাগুলো একই transaction-এ ভাড়াটিয়ার নামে occupied হবে। একই parking slot অন্য কেউ নিলে booking ব্যর্থ হবে—আলাদা slot যেমন G0 বা F-7 তৈরি করে বরাদ্দ দিন।</CardDescription></CardHeader><CardContent className="space-y-5"><div className="grid gap-4 md:grid-cols-2"><FormField id="rental-renter" label="ভাড়াটিয়া" required><NativeSelect id="rental-renter" value={renterId} onChange={(event) => setRenterId(event.target.value)}><option value="">আগের ভাড়াটিয়া বাছুন</option>{renters.data?.data.map((renter) => <option key={renter.id} value={renter.id}>{renter.fullName} · {renter.phone}</option>)}</NativeSelect><a className="text-xs font-medium text-primary hover:underline" href="/renters">নতুন ভাড়াটিয়া যোগ করুন</a></FormField><FormField id="rental-property" label="সম্পত্তি" required><NativeSelect value={propertyId} onChange={(event) => { setPropertyId(event.target.value); setSelectedRents({}); setSearch(""); }}><option value="">বাড়ি/সম্পত্তি বাছুন</option>{properties.data?.data.filter((property) => !property.isArchived).map((property) => <option key={property.id} value={property.id}>{property.name}{property.code ? ` · ${property.code}` : ""}</option>)}</NativeSelect></FormField><FormField id="rental-start" label="শুরুর তারিখ" required><Input id="rental-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required /></FormField><FormField id="rental-billing-day" label="মাসিক invoice-এর তারিখ" required><Input id="rental-billing-day" type="number" min="1" max="28" value={billingDay} onChange={(event) => setBillingDay(event.target.value)} required /></FormField></div>
      <div className="space-y-3 rounded-xl border p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">কোন কোন জায়গা নিচ্ছেন?</h3><p className="text-sm text-muted-foreground">একাধিক জায়গা নির্বাচন করুন; প্রতিটির rent আলাদা দিন।</p></div>{propertyId ? <div className="relative w-full sm:w-64"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input className="pl-9" placeholder="Code বা type খুঁজুন" value={search} onChange={(event) => setSearch(event.target.value)} /></div> : null}</div>
        {!propertyId ? <p className="py-6 text-center text-sm text-muted-foreground">আগে সম্পত্তি বাছুন।</p> : spaces.isLoading ? <p className="py-6 text-center text-sm text-muted-foreground">খালি জায়গা খোঁজা হচ্ছে…</p> : spaces.isError ? <p role="alert" className="py-4 text-sm text-destructive">জায়গার তালিকা আনা যায়নি।</p> : filtered.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">এই search-এ কোনো খালি জায়গা নেই। নতুন floor/unit যোগ বা occupied space মুক্ত হলে এখানে দেখাবে।</p> : <div className="max-h-[28rem] space-y-2 overflow-y-auto">{filtered.map((space) => <SpaceChoice key={space.id} space={space} selected={space.id in selectedRents} rent={selectedRents[space.id] ?? space.defaultRent} onToggle={(checked) => setSelectedRents((current) => { const next = { ...current }; if (checked) next[space.id] = current[space.id] ?? space.defaultRent; else delete next[space.id]; return next; })} onRentChange={(value) => setSelectedRents((current) => ({ ...current, [space.id]: value }))} />)}</div>}
        <div className="flex justify-end border-t pt-3 text-sm">Selected rent total: <Money value={total.toFixed(2)} className="ml-2 font-semibold" /></div>
      </div>
      <div className="grid gap-4 md:grid-cols-2"><FormField id="rental-deposit" label="Security deposit (৳)"><Input id="rental-deposit" type="number" min="0" step="0.01" value={deposit} onChange={(event) => setDeposit(event.target.value)} /></FormField><FormField id="rental-notes" label="চুক্তি/বরাদ্দের নোট"><Input id="rental-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} placeholder="ঐচ্ছিক" /></FormField></div>
      <div className="flex justify-end"><Button onClick={() => booking.mutate()} disabled={booking.isPending || !renterId || !propertyId || Object.keys(selectedRents).length === 0 || !startDate}>{booking.isPending ? "বরাদ্দ হচ্ছে…" : "ভাড়া বরাদ্দ নিশ্চিত করুন"}<FileText /></Button></div>
    </CardContent></Card> : <Card><CardContent className="py-6 text-sm text-muted-foreground">ভাড়া বরাদ্দ করতে `agreement.create` ও `agreement.approve` permission দরকার।</CardContent></Card>}
    {can("agreement.view") ? <Card><CardHeader><CardTitle>চুক্তি ও বর্তমান বরাদ্দ</CardTitle><CardDescription>একই ভাড়াটিয়ার পরের বরাদ্দ আলাদা চুক্তি হিসেবে এখানে দেখা যাবে।</CardDescription></CardHeader><CardContent className="p-0">{agreements.isLoading ? <p className="p-6 text-sm text-muted-foreground">চুক্তির তালিকা আসছে…</p> : agreements.isError ? <p className="p-6 text-sm text-destructive">চুক্তির তালিকা আনা যায়নি।</p> : agreements.data?.data.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-4 py-3">ভাড়াটিয়া</th><th className="px-4 py-3">সম্পত্তি ও জায়গা</th><th className="px-4 py-3">শুরু</th><th className="px-4 py-3">অবস্থা</th><th className="px-4 py-3 text-right">মাসিক rent</th></tr></thead><tbody>{agreements.data.data.map((agreement) => <tr key={agreement.id} className="border-t"><td className="px-4 py-3"><p className="font-medium">{agreement.renter.fullName}</p><p className="text-xs text-muted-foreground">{agreement.number}</p></td><td className="px-4 py-3"><p>{agreement.property.name}</p><p className="text-xs text-muted-foreground">{agreement.spaces.map((line) => line.space.code).join(", ")}</p></td><td className="px-4 py-3">{formatDate(agreement.startDate)}</td><td className="px-4 py-3"><span className="rounded-full bg-secondary px-2 py-1 text-xs">{agreement.status}</span></td><td className="px-4 py-3 text-right"><Money value={agreement.monthlyRent} /></td></tr>)}</tbody></table></div> : <p className="p-8 text-center text-sm text-muted-foreground">এখনো কোনো চুক্তি/বরাদ্দ নেই।</p>}</CardContent></Card> : null}
  </div>;
}

function SpaceChoice({ space, selected, rent, onToggle, onRentChange }: { space: Space; selected: boolean; rent: string; onToggle: (checked: boolean) => void; onRentChange: (value: string) => void }) {
  return <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_180px] sm:items-center"><label className="flex min-w-0 cursor-pointer items-start gap-3"><input type="checkbox" className="mt-1 size-4 accent-primary" checked={selected} onChange={(event) => onToggle(event.target.checked)} /><span className="min-w-0"><span className="block font-medium">{space.code} · {spaceLabel(space)}</span><span className="block truncate text-xs text-muted-foreground">{[space.building?.name, space.floor ? `তলা ${space.floor.level}${space.floor.label ? ` · ${space.floor.label}` : ""}` : null, space.areaSqft ? `${space.areaSqft} sq ft` : null].filter(Boolean).join(" · ") || "Floor/size পরে যোগ করা যাবে"}</span></span></label>{selected ? <FormField id={`rent-${space.id}`} label="এই জায়গার rent (৳)"><Input id={`rent-${space.id}`} type="number" min="0" step="0.01" value={rent} onChange={(event) => onRentChange(event.target.value)} /></FormField> : <p className="text-right text-sm text-muted-foreground">Default ৳{space.defaultRent}/মাস</p>}</div>;
}
