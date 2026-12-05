"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { useEffect } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { FormField, NativeSelect, fieldA11y } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getProperty, listProperties } from "@/features/properties/api/properties.api";
import { showFormError } from "@/lib/api/form-errors";
import { toLatinDigits } from "@/lib/format";
import { tr, useT } from "@/lib/ui-language";
import { queryKeys } from "@/lib/query/query-keys";
import { SPACE_TYPES, createSpace, floorName, listSpaceTypeTemplates, listSpaces, spaceLabel, updateSpace, type Space, type SpaceInput } from "../api/spaces.api";

const makeMoney = () => z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(toLatinDigits(v).replace(/,/g, "")), tr("সঠিক অঙ্ক দিন (দশমিকের পরে সর্বোচ্চ ২ ঘর)", "Enter a valid amount (up to 2 decimal places)"));

const makeSchema = () => { const money = makeMoney(); return z.object({
  propertyId: z.string().min(1, tr("সম্পত্তি বাছুন", "Select a property")),
  code: z
    .string()
    .trim()
    .min(1, tr("কোড দিন", "Enter a code"))
    .max(30, tr("সর্বোচ্চ ৩০ অক্ষর", "Maximum 30 characters"))
    .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _\-/.#]*$/u, tr("অক্ষর, অঙ্ক, স্পেস, '-', '_', '/', '.', '#' চলবে", "Letters, digits, spaces, '-', '_', '/', '.', '#' are allowed")),
  type: z.enum(SPACE_TYPES),
  shopName: z.string().trim().max(200).optional(),
  spaceName: z.string().trim().max(200).optional(),
  spaceTypeTemplateId: z.string(),
  buildingId: z.string(),
  floorId: z.string(),
  areaSqft: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+(\.\d{1,2})?$/.test(toLatinDigits(v)) && Number(toLatinDigits(v)) > 0), tr("সঠিক মাপ দিন", "Enter a valid size")),
  defaultRent: money,
  defaultServiceCharge: money,
}); };
type FormValues = z.infer<ReturnType<typeof makeSchema>>;
const FIELDS = ["propertyId", "code", "type", "spaceTypeTemplateId", "buildingId", "floorId", "areaSqft", "defaultRent", "defaultServiceCharge", "shopName", "spaceName"] as const;

const amount = (v: string) => (v.trim() === "" ? 0 : Number(toLatinDigits(v.trim()).replace(/,/g, "")));
const alphaCodeSuffix = (value: number) => {
  let index = value;
  let suffix = "";
  do {
    suffix = String.fromCharCode(65 + (index % 26)) + suffix;
    index = Math.floor(index / 26) - 1;
  } while (index >= 0);
  return suffix;
};
const floorCode = (level: number) => level < 0 ? `B${Math.abs(level)}` : level === 0 ? "G" : String(level);

function toInput(v: FormValues, existingAttributes: Space["attributes"] = {}): SpaceInput {
  const attributes = { ...existingAttributes };
  if (v.type === "SHOP" && v.shopName?.trim()) attributes.shopName = v.shopName.trim();
  else delete attributes.shopName;
  if (v.type === "OTHER" && v.spaceName?.trim()) attributes.spaceName = v.spaceName.trim();
  else delete attributes.spaceName;
  return {
    code: v.code.trim(),
    type: v.type,
    spaceTypeTemplateId: v.spaceTypeTemplateId || null,
    buildingId: v.buildingId || null,
    floorId: v.floorId || null,
    areaSqft: v.areaSqft.trim() === "" ? null : Number(toLatinDigits(v.areaSqft.trim())),
    defaultRent: amount(v.defaultRent),
    defaultServiceCharge: amount(v.defaultServiceCharge),
    attributes,
  };
}

/** দশমিকের পরের অপ্রয়োজনীয় শূন্য বাদ: "12500.00" → "12500" */
const plain = (m: string | null | undefined) => (m ? m.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1") : "");

/**
 * নতুন ইউনিট বা সম্পাদনা। `propertyId` দিলে সম্পত্তি ঠিক করা (property ডিটেইল থেকে),
 * না দিলে তালিকা থেকে বাছাই। `preset` দিয়ে building/floor আগে থেকে বসানো যায়।
 */
export function SpaceFormDialog({
  open,
  onOpenChange,
  space,
  propertyId,
  preset,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  space?: Space;
  propertyId?: string;
  preset?: { buildingId?: string; floorId?: string };
  onSaved?: (space: Space) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {open && <SpaceForm space={space} fixedPropertyId={space?.propertyId ?? propertyId} preset={preset} onSaved={onSaved} close={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function SpaceForm({
  space,
  fixedPropertyId,
  preset,
  onSaved,
  close,
}: {
  space?: Space;
  fixedPropertyId?: string;
  preset?: { buildingId?: string; floorId?: string };
  onSaved?: (space: Space) => void;
  close: () => void;
}) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const form = useForm<FormValues>({
    resolver: (values, context, options) => zodResolver(makeSchema())(values, context, options),
    defaultValues: {
      propertyId: fixedPropertyId ?? "",
      code: space?.code ?? "",
      type: space?.type ?? "FLAT",
      shopName: typeof space?.attributes.shopName === "string" ? space.attributes.shopName : "",
      spaceName: typeof space?.attributes.spaceName === "string" ? space.attributes.spaceName : "",
      spaceTypeTemplateId: space?.spaceTypeTemplateId ?? "",
      buildingId: space?.buildingId ?? preset?.buildingId ?? "",
      floorId: space?.floorId ?? preset?.floorId ?? "",
      areaSqft: plain(space?.areaSqft),
      defaultRent: plain(space?.defaultRent),
      defaultServiceCharge: plain(space?.defaultServiceCharge),
    },
  });
  const { errors, dirtyFields } = form.formState;
  const [propertyId, buildingId, floorId, type, spaceName] = useWatch({ control: form.control, name: ["propertyId", "buildingId", "floorId", "type", "spaceName"] });

  // সম্পত্তি বাছাইয়ের তালিকা (শুধু যখন ঠিক করা নেই) আর বাছাই করা সম্পত্তির বিল্ডিং/তলা
  const properties = useQuery({
    queryKey: queryKeys.properties.list({ pageSize: 100, sort: "name", order: "asc" }),
    queryFn: () => listProperties({ pageSize: 100, sort: "name", order: "asc" }),
    enabled: !fixedPropertyId,
  });
  const typeTemplates = useQuery({ queryKey: ["workspace", "space-types"], queryFn: listSpaceTypeTemplates, enabled: !space });
  const detail = useQuery({
    queryKey: queryKeys.properties.detail(propertyId),
    queryFn: () => getProperty(propertyId),
    enabled: Boolean(propertyId),
  });
  const buildings = detail.data?.buildings ?? [];
  // এক সম্পত্তি = এক ভবন: একটাই building হলে বাছাই লুকানো, তলা সরাসরি সেই ভবনের
  const singleBuildingId = buildings.length === 1 ? buildings[0].id : "";
  const effectiveBuildingId = buildingId || singleBuildingId;
  const floors = buildings.find((b) => b.id === effectiveBuildingId)?.floorsByBuilding ?? [];
  const selectedFloor = floors.find((floor) => floor.id === floorId);
  const existingSpaces = useQuery({
    queryKey: queryKeys.spaces.list({ propertyId, floorId, type, page: 1, pageSize: 100, sort: "code", order: "asc" }),
    queryFn: () => listSpaces({ propertyId, floorId, type, page: 1, pageSize: 100, sort: "code", order: "asc" }),
    enabled: !space && Boolean(propertyId && floorId),
  });
  useEffect(() => {
    if (space || !floorId || form.getFieldState("code").isDirty) return;
    const level = selectedFloor?.level ?? 0;
    const floorPrefix = floorCode(level);
    const otherCode = spaceName?.trim().split(/\s+/).map((word) => word[0]).join("").replace(/[^\p{L}\p{N}]/gu, "").toLocaleUpperCase() || "OT";
    const prefix = type === "FLAT" && level > 0 ? `${level}` : `${floorPrefix}-${type === "SHOP" ? "SP" : type === "PARKING" ? "PR" : type === "ROOM" ? "SR" : type === "FLAT" ? "FL" : type === "SEAT" ? "ST" : type === "OTHER" ? otherCode : type}-`;
    const used = new Set((existingSpaces.data?.data ?? []).map((item) => item.code.toLocaleLowerCase()));
    let suggestion = "";
    for (let index = 0; index < 500; index += 1) {
      const suffix = type === "FLAT" && level > 0 ? alphaCodeSuffix(index) : String(index + 1).padStart(2, "0");
      const candidate = `${prefix}${suffix}`;
      if (!used.has(candidate.toLocaleLowerCase())) { suggestion = candidate; break; }
    }
    if (suggestion) form.setValue("code", suggestion, { shouldDirty: false, shouldValidate: true });
  }, [existingSpaces.data, floorId, form, space, spaceName, type, selectedFloor?.level]);

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      if (!space) return createSpace({ propertyId: v.propertyId, ...toInput(v) });
      // শুধু বদলানো ঘর পাঠানো; building বদলালে floor ও যায় (backend মিলিয়ে দেখে)
      const all = toInput(v, space.attributes);
      const changed = Object.fromEntries(
        (Object.keys(all) as (keyof SpaceInput)[])
          .filter((k) => (k !== "attributes" && dirtyFields[k]) || ((k === "floorId" || k === "buildingId") && (dirtyFields.buildingId || dirtyFields.floorId)))
          .map((k) => [k, all[k]]),
      );
      if (dirtyFields.shopName || dirtyFields.spaceName || (dirtyFields.type && (space.type === "OTHER" || space.type === "SHOP"))) changed.attributes = all.attributes;
      return updateSpace(space.id, { version: space.version, ...changed });
    },
    onSuccess: async (saved) => {
      onSaved?.(saved);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.properties.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success(space ? tr("জায়গা সংরক্ষণ হয়েছে", "Space saved") : tr("নতুন জায়গা যোগ হয়েছে", "New space added"));
      close();
    },
    onError: (e) =>
      showFormError(e, form.setError, FIELDS, {
        ERR_SPACE_CODE_TAKEN: "code",
        ERR_FLOOR_INVALID: "floorId",
        ERR_PLACEMENT_MISMATCH: "floorId",
        ERR_BUILDING_INVALID: "buildingId",
      }),
  });

  const field = (name: (typeof FIELDS)[number]) => ({ ...fieldA11y(`space-${name}`, errors[name]?.message), ...form.register(name) });

  return (
    <form noValidate onSubmit={form.handleSubmit((v) => { if (!space && !v.spaceTypeTemplateId) { form.setError("spaceTypeTemplateId", { type: "required", message: t("জায়গার ধরন বাছুন", "Select a space type") }); return; } mutation.mutate(v); })} className="space-y-5">
      <DialogHeader>
        <DialogTitle>{space ? t(`জায়গা ${space.code} সম্পাদনা`, `Edit space ${space.code}`) : t("নতুন জায়গা", "New space")}</DialogTitle>
        <DialogDescription>{t("ফ্ল্যাট, দোকান, parking slot বা অন্য যে জায়গা আলাদা করে ভাড়া দেন।", "A flat, shop, parking slot or any other space you rent out separately.")}</DialogDescription>
      </DialogHeader>

      {!fixedPropertyId && (
        <FormField id="space-propertyId" label={t("সম্পত্তি", "Property")} required error={errors.propertyId?.message}>
          <NativeSelect
            {...field("propertyId")}
            onChange={(e) => {
              form.setValue("propertyId", e.target.value, { shouldValidate: true, shouldDirty: true });
              form.setValue("buildingId", "");
              form.setValue("floorId", "");
            }}
          >
            <option value="">{properties.isLoading ? t("লোড হচ্ছে…", "Loading…") : t("বাছুন", "Select")}</option>
            {properties.data?.data.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="space-code" label={t("কোড", "Code")} required error={errors.code?.message} hint={space ? t("তৈরির পর code পরিবর্তন করা যাবে না", "Code cannot be changed after creation") : t("যেমন: A-3, দোকান ৫", "e.g. A-3, Shop 5")}>
          {space ? <><input type="hidden" {...field("code")} /><div aria-readonly="true" className="flex h-8 items-center rounded-lg border border-input bg-muted/40 px-2.5 text-sm text-muted-foreground">{space.code}</div></> : <Input autoFocus autoComplete="off" {...field("code")} />}
        </FormField>
        {space ? <FormField id="space-type" label={t("জায়গার ধরন", "Space type")}><div className="flex h-10 items-center rounded-lg border border-input bg-muted/40 px-3 text-sm text-muted-foreground">{spaceLabel(space)}</div></FormField> : <FormField id="space-type" label={t("জায়গার ধরন", "Space type")} required error={errors.spaceTypeTemplateId?.message}><NativeSelect value={form.watch("spaceTypeTemplateId")} disabled={typeTemplates.isLoading} onChange={(event) => { const selected = typeTemplates.data?.find((item) => item.id === event.target.value); if (!selected) return; form.setValue("spaceTypeTemplateId", selected.id, { shouldDirty: true, shouldValidate: true }); form.setValue("type", selected.type, { shouldDirty: true }); form.setValue("defaultRent", String(selected.defaultRent), { shouldDirty: true }); form.setValue("defaultServiceCharge", String(selected.defaultServiceCharge), { shouldDirty: true }); if (selected.type === "OTHER") form.setValue("spaceName", selected.nameEn, { shouldDirty: true }); }}><option value="">{typeTemplates.isLoading ? t("ধরন আসছে…", "Loading types…") : t("জায়গার ধরন বাছুন", "Select a space type")}</option>{typeTemplates.data?.filter((template) => template.isActive).map((template) => <option key={template.id} value={template.id}>{t(`${template.nameBn} / ${template.nameEn}`, template.nameEn)}</option>)}</NativeSelect></FormField>}
        {form.watch("type") === "SHOP" && <FormField id="space-shop-name" label={t("দোকানের নাম · ঐচ্ছিক", "Shop name · optional")} error={errors.shopName?.message}><Input maxLength={200} placeholder={t("যেমন: রহমান স্টোর", "e.g. Rahman Store")} {...field("shopName")} /></FormField>}
        {form.watch("type") === "OTHER" && <FormField id="space-name" label={t("জায়গার নাম", "Space name")} error={errors.spaceName?.message} hint={t("যেমন: Store Room", "e.g. Store Room")}><Input maxLength={200} {...field("spaceName")} /></FormField>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {buildings.length > 1 && (
        <FormField id="space-buildingId" label={t("ভবন", "Building")} error={errors.buildingId?.message}>
          <NativeSelect
            {...field("buildingId")}
            disabled={!propertyId || buildings.length === 0}
            onChange={(e) => {
              form.setValue("buildingId", e.target.value, { shouldDirty: true });
              form.setValue("floorId", "", { shouldDirty: true });
            }}
          >
            <option value="">{t("কোনোটি নয়", "None")}</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        )}
        <FormField id="space-floorId" label={t("তলা", "Floor")} error={errors.floorId?.message} hint={propertyId && floors.length === 0 ? t("আগে সম্পত্তির পাতায় \"তলা সাজান\" দিন", "First set up floors on the property page") : undefined}>
          <NativeSelect
            {...field("floorId")}
            disabled={floors.length === 0}
            onChange={(e) => {
              form.setValue("floorId", e.target.value, { shouldDirty: true });
              // তলা বাছলে তার ভবনও সাথে যায় (একটাই ভবন হলে সেটা লুকানো থাকে)
              if (singleBuildingId && buildingId !== singleBuildingId) {
                form.setValue("buildingId", e.target.value ? singleBuildingId : "", { shouldDirty: true });
              }
            }}
          >
            <option value="">{floors.length ? t("কোনোটি নয়", "None") : "—"}</option>
            {floors.map((f) => (
              <option key={f.id} value={f.id}>
                {floorName(f)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="space-defaultRent" label={t("মাসিক ভাড়া (৳)", "Monthly rent (৳)")} error={errors.defaultRent?.message}>
          <Input inputMode="decimal" placeholder={t("০", "0")} className="tabular-nums" {...field("defaultRent")} />
        </FormField>
        <FormField id="space-defaultServiceCharge" label={t("সার্ভিস চার্জ (৳)", "Service charge (৳)")} error={errors.defaultServiceCharge?.message}>
          <Input inputMode="decimal" placeholder={t("০", "0")} className="tabular-nums" {...field("defaultServiceCharge")} />
        </FormField>
        <FormField id="space-areaSqft" label={t("আয়তন (বর্গফুট)", "Area (sq ft)")} error={errors.areaSqft?.message}>
          <Input inputMode="decimal" className="tabular-nums" {...field("areaSqft")} />
        </FormField>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">{t("ভাড়া ও সার্ভিস চার্জ চুক্তি বানানোর সময় প্রস্তাব হিসেবে বসবে; প্রতিটি চুক্তিতে আলাদা করা যায়।", "Rent and service charge are suggested when creating an agreement; each agreement can override them.")}</p>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>
          {t("বাতিল", "Cancel")}
        </Button>
        <Button type="submit" disabled={mutation.isPending || (space && Object.keys(dirtyFields).length === 0)}>
          {mutation.isPending ? t("সংরক্ষণ হচ্ছে…", "Saving…") : space ? t("সংরক্ষণ করুন", "Save") : t("যোগ করুন", "Add")}
        </Button>
      </DialogFooter>
    </form>
  );
}
