"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  FormField,
  fieldA11y,
  textareaClass,
} from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { showFormError } from "@/lib/api/form-errors";
import { toLatinDigits } from "@/lib/format";
import { tr, useT } from "@/lib/ui-language";
import { queryKeys } from "@/lib/query/query-keys";
import {
  createProperty,
  updateProperty,
  type Property,
  type PropertyInput,
} from "../api/properties.api";

// ঘরগুলো string; জমার সময় backend এর আকারে বদলানো হয় (খালি → null)
const coord = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine(
      (v) =>
        v === "" ||
        (/^-?\d+(\.\d+)?$/.test(toLatinDigits(v)) &&
          Math.abs(Number(toLatinDigits(v))) <= max &&
          Number(toLatinDigits(v)) >= min),
      tr("সঠিক মান দিন", "Enter a valid value"),
    );

const makeSchema = () => z
  .object({
    name: z.string().trim().min(2, tr("কমপক্ষে ২ অক্ষর", "At least 2 characters")).max(160),
    code: z
      .string()
      .trim()
      .max(20, tr("সর্বোচ্চ ২০ অক্ষর", "At most 20 characters"))
      .refine(
        (v) => v === "" || /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v),
        tr("শুধু ইংরেজি অক্ষর, অঙ্ক, '-' বা '_'", "Only English letters, digits, '-' or '_'"),
      ),
    address: z.string().trim().min(3, tr("ঠিকানা দিন", "Enter an address")).max(500),
    division: z.string().trim().max(60),
    district: z.string().trim().max(60),
    upazila: z.string().trim().max(60),
    latitude: coord(-90, 90),
    longitude: coord(-180, 180),
    notes: z.string().trim().max(2000),
  })
  .refine((v) => (v.latitude === "") === (v.longitude === ""), {
    message: tr("অক্ষাংশ ও দ্রাঘিমাংশ দুটোই দিন, বা কোনোটাই নয়", "Provide both latitude and longitude, or neither"),
    path: ["longitude"],
  });

type FormValues = z.infer<ReturnType<typeof makeSchema>>;
const FIELDS = [
  "name",
  "code",
  "address",
  "division",
  "district",
  "upazila",
  "latitude",
  "longitude",
  "notes",
] as const;

const nul = (v: string) => (v.trim() === "" ? null : v.trim());
const num = (v: string) =>
  v.trim() === "" ? null : Number(toLatinDigits(v.trim()));

function toInput(v: FormValues): PropertyInput {
  return {
    name: v.name.trim(),
    code: nul(v.code)?.toUpperCase() ?? null,
    address: v.address.trim(),
    division: nul(v.division),
    district: nul(v.district),
    upazila: nul(v.upazila),
    latitude: num(v.latitude),
    longitude: num(v.longitude),
    notes: nul(v.notes),
  };
}

const toValues = (p?: Property): FormValues => ({
  name: p?.name ?? "",
  code: p?.code ?? "",
  address: p?.address ?? "",
  division: p?.division ?? "",
  district: p?.district ?? "",
  upazila: p?.upazila ?? "",
  latitude: p?.latitude ?? "",
  longitude: p?.longitude ?? "",
  notes: p?.notes ?? "",
});

/** property দিলে সম্পাদনা, না দিলে নতুন। খোলার সময় নতুন করে mount হয়, তাই পুরনো লেখা থাকে না। */
export function PropertyFormDialog({
  open,
  onOpenChange,
  property,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  property?: Property;
  onSaved?: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        {open && (
          <PropertyForm
            property={property}
            onDone={(id) => {
              onOpenChange(false);
              onSaved?.(id);
            }}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PropertyForm({
  property,
  onDone,
  onCancel,
}: {
  property?: Property;
  onDone: (id: string) => void;
  onCancel: () => void;
}) {
  const { t, language } = useT();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const schema = useMemo(() => makeSchema(), [language]);
  const queryClient = useQueryClient();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toValues(property),
  });
  const { errors, isDirty } = form.formState;

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      property
        ? updateProperty(property.id, toInput(values))
        : createProperty(toInput(values)),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.properties.all,
      });
      toast.success(
        property ? t("সম্পত্তির তথ্য সংরক্ষণ হয়েছে", "Property details saved") : t("নতুন সম্পত্তি যোগ হয়েছে", "New property added"),
      );
      onDone(saved.id);
    },
    onError: (error) =>
      showFormError(error, form.setError, FIELDS, {
        ERR_PROPERTY_CODE_TAKEN: "code",
      }),
  });

  const field = (name: (typeof FIELDS)[number]) => ({
    ...fieldA11y(`property-${name}`, errors[name]?.message),
    ...form.register(name),
  });

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-5"
    >
      <DialogHeader>
        <DialogTitle>
          {property ? t("সম্পত্তি সম্পাদনা", "Edit property") : t("নতুন সম্পত্তি", "New property")}
        </DialogTitle>
        <DialogDescription>
          {t("বাড়ি, মার্কেট বা কমপ্লেক্স: যেখানে আপনার ইউনিটগুলো আছে।", "A house, market or complex where your units are.")}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <FormField
          id="property-name"
          label={t("নাম", "Name")}
          required
          error={errors.name?.message}
        >
          <Input placeholder={t("যেমন: রহমান ভিলা", "e.g. Rahman Villa")} autoFocus {...field("name")} />
        </FormField>
        <FormField
          id="property-code"
          label={t("কোড", "Code")}
          error={errors.code?.message}
          hint={t("ঐচ্ছিক, যেমন RV-01", "Optional, e.g. RV-01")}
        >
          <Input
            className="font-mono uppercase"
            autoComplete="off"
            {...field("code")}
          />
        </FormField>
      </div>

      <FormField
        id="property-address"
        label={t("ঠিকানা", "Address")}
        required
        error={errors.address?.message}
      >
        <Input placeholder={t("বাড়ি, রোড, এলাকা", "House, road, area")} {...field("address")} />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField
          id="property-division"
          label={t("বিভাগ", "Division")}
          error={errors.division?.message}
        >
          <Input placeholder={t("ঢাকা", "Dhaka")} {...field("division")} />
        </FormField>
        <FormField
          id="property-district"
          label={t("জেলা", "District")}
          error={errors.district?.message}
        >
          <Input placeholder={t("ঢাকা", "Dhaka")} {...field("district")} />
        </FormField>
        <FormField
          id="property-upazila"
          label={t("উপজেলা/থানা", "Upazila/Thana")}
          error={errors.upazila?.message}
        >
          <Input placeholder={t("মিরপুর", "Mirpur")} {...field("upazila")} />
        </FormField>
      </div>

      <details
        className="rounded-lg border border-border p-3 [&[open]>summary]:mb-3"
        open={Boolean(property?.latitude || property?.notes)}
      >
        <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
          {t("ম্যাপের অবস্থান ও নোট (ঐচ্ছিক)", "Map location and notes (optional)")}
        </summary>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="property-latitude"
              label={t("অক্ষাংশ (latitude)", "Latitude")}
              error={errors.latitude?.message}
            >
              <Input
                inputMode="decimal"
                placeholder="23.8103"
                {...field("latitude")}
              />
            </FormField>
            <FormField
              id="property-longitude"
              label={t("দ্রাঘিমাংশ (longitude)", "Longitude")}
              error={errors.longitude?.message}
            >
              <Input
                inputMode="decimal"
                placeholder="90.4125"
                {...field("longitude")}
              />
            </FormField>
          </div>
          <FormField
            id="property-notes"
            label={t("নোট", "Notes")}
            error={errors.notes?.message}
          >
            <textarea rows={3} className={textareaClass} {...field("notes")} />
          </FormField>
        </div>
      </details>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={mutation.isPending}
        >
          {t("বাতিল", "Cancel")}
        </Button>
        <Button
          type="submit"
          disabled={mutation.isPending || (property && !isDirty)}
        >
          {mutation.isPending
            ? t("সংরক্ষণ হচ্ছে…", "Saving…")
            : property
              ? t("সংরক্ষণ করুন", "Save")
              : t("যোগ করুন", "Add")}
        </Button>
      </DialogFooter>
    </form>
  );
}
