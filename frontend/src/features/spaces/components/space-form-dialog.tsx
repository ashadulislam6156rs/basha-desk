"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormField, NativeSelect, fieldA11y } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getProperty, listProperties } from "@/features/properties/api/properties.api";
import { showFormError } from "@/lib/api/form-errors";
import { toLatinDigits } from "@/lib/format";
import { queryKeys } from "@/lib/query/query-keys";
import { SPACE_TYPES, SPACE_TYPE_LABEL, createSpace, floorName, listSpaceTypeTemplates, updateSpace, type Space, type SpaceInput, type SpaceType } from "../api/spaces.api";

const money = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(toLatinDigits(v).replace(/,/g, "")), "সঠিক অঙ্ক দিন (দশমিকের পরে সর্বোচ্চ ২ ঘর)");

const schema = z.object({
  propertyId: z.string().min(1, "সম্পত্তি বাছুন"),
  code: z
    .string()
    .trim()
    .min(1, "কোড দিন")
    .max(30, "সর্বোচ্চ ৩০ অক্ষর")
    .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _\-/.#]*$/u, "অক্ষর, অঙ্ক, স্পেস, '-', '_', '/', '.', '#' চলবে"),
  type: z.enum(SPACE_TYPES),
  spaceTypeTemplateId: z.string(),
  buildingId: z.string(),
  floorId: z.string(),
  areaSqft: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+(\.\d{1,2})?$/.test(toLatinDigits(v)) && Number(toLatinDigits(v)) > 0), "সঠিক মাপ দিন"),
  defaultRent: money,
  defaultServiceCharge: money,
});
type FormValues = z.infer<typeof schema>;
const FIELDS = ["propertyId", "code", "type", "spaceTypeTemplateId", "buildingId", "floorId", "areaSqft", "defaultRent", "defaultServiceCharge"] as const;

const amount = (v: string) => (v.trim() === "" ? 0 : Number(toLatinDigits(v.trim()).replace(/,/g, "")));

function toInput(v: FormValues): SpaceInput {
  return {
    code: v.code.trim(),
    type: v.type,
    spaceTypeTemplateId: v.spaceTypeTemplateId || null,
    buildingId: v.buildingId || null,
    floorId: v.floorId || null,
    areaSqft: v.areaSqft.trim() === "" ? null : Number(toLatinDigits(v.areaSqft.trim())),
    defaultRent: amount(v.defaultRent),
    defaultServiceCharge: amount(v.defaultServiceCharge),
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
  const queryClient = useQueryClient();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      propertyId: fixedPropertyId ?? "",
      code: space?.code ?? "",
      type: space?.type ?? "FLAT",
      spaceTypeTemplateId: space?.spaceTypeTemplateId ?? "",
      buildingId: space?.buildingId ?? preset?.buildingId ?? "",
      floorId: space?.floorId ?? preset?.floorId ?? "",
      areaSqft: plain(space?.areaSqft),
      defaultRent: plain(space?.defaultRent),
      defaultServiceCharge: plain(space?.defaultServiceCharge),
    },
  });
  const { errors, dirtyFields } = form.formState;
  const [propertyId, buildingId] = useWatch({ control: form.control, name: ["propertyId", "buildingId"] });

  // সম্পত্তি বাছাইয়ের তালিকা (শুধু যখন ঠিক করা নেই) আর বাছাই করা সম্পত্তির বিল্ডিং/তলা
  const properties = useQuery({
    queryKey: queryKeys.properties.list({ pageSize: 100, sort: "name", order: "asc" }),
    queryFn: () => listProperties({ pageSize: 100, sort: "name", order: "asc" }),
    enabled: !fixedPropertyId,
  });
  const typeTemplates = useQuery({ queryKey: ["workspace", "space-types"], queryFn: listSpaceTypeTemplates });
  const detail = useQuery({
    queryKey: queryKeys.properties.detail(propertyId),
    queryFn: () => getProperty(propertyId),
    enabled: Boolean(propertyId),
  });
  const buildings = detail.data?.buildings ?? [];
  const floors = buildings.find((b) => b.id === buildingId)?.floorsByBuilding ?? [];

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      if (!space) return createSpace({ propertyId: v.propertyId, ...toInput(v) });
      // শুধু বদলানো ঘর পাঠানো; building বদলালে floor ও যায় (backend মিলিয়ে দেখে)
      const all = toInput(v);
      const changed = Object.fromEntries(
        (Object.keys(all) as (keyof SpaceInput)[])
          .filter((k) => dirtyFields[k] || ((k === "floorId" || k === "buildingId") && (dirtyFields.buildingId || dirtyFields.floorId)))
          .map((k) => [k, all[k]]),
      );
      return updateSpace(space.id, { version: space.version, ...changed });
    },
    onSuccess: async (saved) => {
      onSaved?.(saved);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.properties.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success(space ? "জায়গা সংরক্ষণ হয়েছে" : "নতুন জায়গা যোগ হয়েছে");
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
    <form noValidate onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-5">
      <DialogHeader>
        <DialogTitle>{space ? `জায়গা ${space.code} সম্পাদনা` : "নতুন জায়গা"}</DialogTitle>
        <DialogDescription>ফ্ল্যাট, দোকান, parking slot বা অন্য যে জায়গা আলাদা করে ভাড়া দেন।</DialogDescription>
      </DialogHeader>

      {!fixedPropertyId && (
        <FormField id="space-propertyId" label="সম্পত্তি" required error={errors.propertyId?.message}>
          <NativeSelect
            {...field("propertyId")}
            onChange={(e) => {
              form.setValue("propertyId", e.target.value, { shouldValidate: true, shouldDirty: true });
              form.setValue("buildingId", "");
              form.setValue("floorId", "");
            }}
          >
            <option value="">{properties.isLoading ? "লোড হচ্ছে…" : "বাছুন"}</option>
            {properties.data?.data.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="space-code" label="কোড" required error={errors.code?.message} hint="যেমন: A-3, দোকান ৫">
          <Input autoFocus autoComplete="off" {...field("code")} />
        </FormField>
        <FormField id="space-template" label="জায়গার ধরন" error={errors.spaceTypeTemplateId?.message} hint="ধরন module থেকে বেছে নিলে default rent prefill হবে।">
          <NativeSelect value={form.watch("spaceTypeTemplateId")} onChange={(event) => { const selected = typeTemplates.data?.find((item) => item.id === event.target.value); form.setValue("spaceTypeTemplateId", event.target.value, { shouldDirty: true }); if (selected) { form.setValue("type", selected.type, { shouldDirty: true }); form.setValue("defaultRent", String(selected.defaultRent), { shouldDirty: true }); form.setValue("defaultServiceCharge", String(selected.defaultServiceCharge), { shouldDirty: true }); } }}>
            <option value="">Built-in ধরন বাছুন</option>
            {typeTemplates.data?.filter((item) => item.isActive).map((template) => <option key={template.id} value={template.id}>{template.nameBn} / {template.nameEn}</option>)}
          </NativeSelect>
        </FormField>
        {!form.watch("spaceTypeTemplateId") ? <FormField id="space-type" label="সিস্টেম type" required error={errors.type?.message}><NativeSelect {...field("type")} onChange={(event) => { form.setValue("type", event.target.value as SpaceType, { shouldDirty: true }); form.setValue("spaceTypeTemplateId", "", { shouldDirty: true }); }}>{SPACE_TYPES.map((t: SpaceType) => <option key={t} value={t}>{SPACE_TYPE_LABEL[t]}</option>)}</NativeSelect></FormField> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="space-buildingId" label="বিল্ডিং" error={errors.buildingId?.message}>
          <NativeSelect
            {...field("buildingId")}
            disabled={!propertyId || buildings.length === 0}
            onChange={(e) => {
              form.setValue("buildingId", e.target.value, { shouldDirty: true });
              form.setValue("floorId", "", { shouldDirty: true });
            }}
          >
            <option value="">{buildings.length ? "কোনোটি নয়" : "বিল্ডিং নেই"}</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="space-floorId" label="তলা" error={errors.floorId?.message}>
          <NativeSelect {...field("floorId")} disabled={floors.length === 0}>
            <option value="">{floors.length ? "কোনোটি নয়" : "—"}</option>
            {floors.map((f) => (
              <option key={f.id} value={f.id}>
                {floorName(f)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="space-defaultRent" label="মাসিক ভাড়া (৳)" error={errors.defaultRent?.message}>
          <Input inputMode="decimal" placeholder="০" className="tabular-nums" {...field("defaultRent")} />
        </FormField>
        <FormField id="space-defaultServiceCharge" label="সার্ভিস চার্জ (৳)" error={errors.defaultServiceCharge?.message}>
          <Input inputMode="decimal" placeholder="০" className="tabular-nums" {...field("defaultServiceCharge")} />
        </FormField>
        <FormField id="space-areaSqft" label="আয়তন (বর্গফুট)" error={errors.areaSqft?.message}>
          <Input inputMode="decimal" className="tabular-nums" {...field("areaSqft")} />
        </FormField>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">ভাড়া ও সার্ভিস চার্জ চুক্তি বানানোর সময় প্রস্তাব হিসেবে বসবে; প্রতিটি চুক্তিতে আলাদা করা যায়।</p>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>
          বাতিল
        </Button>
        <Button type="submit" disabled={mutation.isPending || (space && Object.keys(dirtyFields).length === 0)}>
          {mutation.isPending ? "সংরক্ষণ হচ্ছে…" : space ? "সংরক্ষণ করুন" : "যোগ করুন"}
        </Button>
      </DialogFooter>
    </form>
  );
}
