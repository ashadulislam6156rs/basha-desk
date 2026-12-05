"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormField, fieldA11y } from "@/components/common/form-field";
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
import { formatNumber, toLatinDigits } from "@/lib/format";
import { tr, useT } from "@/lib/ui-language";
import { queryKeys } from "@/lib/query/query-keys";
import {
  createFloor,
  setupFloors,
  updateFloor,
  type Building,
  type Floor,
} from "../api/properties.api";

/** বাংলা/ইংরেজি অঙ্কের পূর্ণসংখ্যা, খালি চলবে কি না */
const intText = (min: number, max: number, optional: boolean) =>
  z
    .string()
    .trim()
    .refine(
      (v) =>
        (optional && v === "") ||
        (/^-?\d+$/.test(toLatinDigits(v)) &&
          +toLatinDigits(v) >= min &&
          +toLatinDigits(v) <= max),
      tr(`${min} থেকে ${max} এর মধ্যে পূর্ণসংখ্যা দিন`, `Enter a whole number between ${min} and ${max}`),
    );
const toInt = (v: string) =>
  v.trim() === "" ? null : Number(toLatinDigits(v.trim()));

function useSaved(propertyId: string, message: string, close: () => void) {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.properties.detail(propertyId),
      }),
      queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all }),
    ]);
    toast.success(message);
    close();
  };
}

// ── তলা setup (এক সম্পত্তি = এক ভবন) ──

const makeSetupSchema = () => z
  .object({
    floorsAbove: intText(0, 200, false),
    ground: z.boolean(),
    basements: intText(0, 10, false),
  })
  .refine((v) => toInt(v.floorsAbove)! > 0 || v.ground || toInt(v.basements)! > 0, {
    message: tr("অন্তত একটি তলা দিন", "Add at least one floor"),
    path: ["floorsAbove"],
  });
type SetupValues = z.infer<ReturnType<typeof makeSetupSchema>>;

export function FloorSetupDialog({
  open,
  onOpenChange,
  propertyId,
  floorsAbove,
  hasGround,
  basements,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  propertyId: string;
  /** বর্তমান কাঠামো, form এ আগে থেকে বসানোর জন্য */
  floorsAbove: number;
  hasGround: boolean;
  basements: number;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <FloorSetupForm
            propertyId={propertyId}
            initial={{ floorsAbove, hasGround, basements }}
            close={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FloorSetupForm({
  propertyId,
  initial,
  close,
}: {
  propertyId: string;
  initial: { floorsAbove: number; hasGround: boolean; basements: number };
  close: () => void;
}) {
  const { t, language: locale } = useT();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const setupSchema = useMemo(() => makeSetupSchema(), [locale]);
  const fresh = initial.floorsAbove === 0 && !initial.hasGround && initial.basements === 0;
  const form = useForm<SetupValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: {
      floorsAbove: fresh ? "" : String(initial.floorsAbove),
      ground: fresh ? true : initial.hasGround,
      basements: String(initial.basements),
    },
  });
  const { errors } = form.formState;
  const [above, ground, basements] = useWatch({ control: form.control, name: ["floorsAbove", "ground", "basements"] });
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (v: SetupValues) =>
      setupFloors({
        propertyId,
        floorsAbove: toInt(v.floorsAbove)!,
        ground: v.ground,
        basements: toInt(v.basements)!,
      }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.properties.detail(propertyId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.properties.all }),
      ]);
      toast.success(result.created ? t(`${formatNumber(result.created)}টি তলা যোগ হয়েছে`, `${formatNumber(result.created, locale)} floors added`) : t("নতুন কোনো তলা লাগেনি, সব আগে থেকেই আছে", "No new floors needed, all already exist"));
      close();
    },
    onError: (e) => showFormError(e, form.setError, ["floorsAbove", "basements"]),
  });

  const n = (v: string) => {
    const x = Number(toLatinDigits(v.trim()));
    return Number.isInteger(x) && x > 0 ? x : 0;
  };
  const summary = [
    n(above) && t(`১–${formatNumber(n(above))} তলা`, `1–${n(above)} floors`),
    ground && t("নিচতলা", "Ground floor"),
    n(basements) && t(`${formatNumber(n(basements))}টি বেসমেন্ট`, `${n(basements)} basement${n(basements) === 1 ? "" : "s"}`),
  ].filter(Boolean);

  return (
    <form noValidate onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-5">
      <DialogHeader>
        <DialogTitle>{t("তলা সাজান", "Set up floors")}</DialogTitle>
        <DialogDescription>
          {t("ভবনে কয়টা তলা আছে দিন; সব তলা একবারে তৈরি হবে। আগে থেকে থাকা তলা ও তার জায়গা অপরিবর্তিত থাকবে।", "Enter how many floors the building has; all floors are created at once. Existing floors and their spaces stay unchanged.")}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="setup-above" label={t("উপরের তলা", "Upper floors")} required error={errors.floorsAbove?.message} hint={t("নিচতলা বাদে, যেমন ৯", "Excluding ground floor, e.g. 9")}>
          <Input inputMode="numeric" autoFocus placeholder={t("৯", "9")} {...fieldA11y("setup-above", errors.floorsAbove?.message)} {...form.register("floorsAbove")} />
        </FormField>
        <FormField id="setup-basements" label={t("বেসমেন্ট", "Basements")} error={errors.basements?.message} hint={t("না থাকলে ০", "0 if none")}>
          <Input inputMode="numeric" placeholder={t("০", "0")} {...fieldA11y("setup-basements", errors.basements?.message)} {...form.register("basements")} />
        </FormField>
      </div>
      <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-primary" {...form.register("ground")} />
        <span>
          <span className="font-medium">{t("নিচতলা (Ground floor) আছে", "Has a ground floor")}</span>
          <span className="block text-muted-foreground">{t("দোকান, পার্কিং বা গার্ড রুম থাকলে টিক দিন।", "Tick if there are shops, parking or a guard room.")}</span>
        </span>
      </label>
      {summary.length > 0 && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{t("তৈরি হবে:", "Will create:")} {summary.join(" + ")}</p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>
          {t("বাতিল", "Cancel")}
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? t("তৈরি হচ্ছে…", "Creating…") : t("তলা তৈরি করুন", "Create floors")}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ── Floor ──

const makeFloorSchema = () => z.object({
  level: intText(-10, 200, false),
  label: z.string().trim().max(60),
});
type FloorValues = z.infer<ReturnType<typeof makeFloorSchema>>;

export function FloorDialog({
  open,
  onOpenChange,
  propertyId,
  building,
  floor,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  propertyId: string;
  building: Building;
  floor?: Floor;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <FloorForm
            propertyId={propertyId}
            building={building}
            floor={floor}
            close={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FloorForm({
  propertyId,
  building,
  floor,
  close,
}: {
  propertyId: string;
  building: Building;
  floor?: Floor;
  close: () => void;
}) {
  const { t, language: locale } = useT();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const floorSchema = useMemo(() => makeFloorSchema(), [locale]);
  // নতুন তলার জন্য পরের খালি level প্রস্তাব
  const nextLevel = building.floorsByBuilding.length
    ? Math.max(...building.floorsByBuilding.map((f) => f.level)) + 1
    : 0;
  const form = useForm<FloorValues>({
    resolver: zodResolver(floorSchema),
    defaultValues: {
      level: String(floor?.level ?? nextLevel),
      label: floor?.label ?? "",
    },
  });
  const { errors } = form.formState;
  const onSaved = useSaved(
    propertyId,
    floor ? t("তলা সংরক্ষণ হয়েছে", "Floor saved") : t("তলা যোগ হয়েছে", "Floor added"),
    close,
  );

  const mutation = useMutation({
    mutationFn: (v: FloorValues) => {
      const body = { level: toInt(v.level)!, label: v.label.trim() || null };
      return floor
        ? updateFloor(floor.id, body)
        : createFloor({ buildingId: building.id, ...body });
    },
    onSuccess: onSaved,
    onError: (e) =>
      showFormError(e, form.setError, ["level", "label"], {
        ERR_FLOOR_LEVEL_TAKEN: "level",
      }),
  });

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-5"
    >
      <DialogHeader>
        <DialogTitle>{floor ? t("তলা সম্পাদনা", "Edit floor") : t("নতুন তলা", "New floor")}</DialogTitle>
        <DialogDescription>
          {t("০ = নিচতলা, ১ = ১ তলা, -১ = বেসমেন্ট ১। ছাদ বা মেজানাইনের মতো আলাদা তলাও এখানে যোগ করুন।", "0 = ground floor, 1 = floor 1, -1 = basement 1. You can also add separate floors such as a rooftop or mezzanine.")}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <FormField
          id="floor-level"
          label={t("তলা নম্বর", "Floor number")}
          required
          error={errors.level?.message}
          hint={t("০ = নিচতলা, -১ = বেসমেন্ট", "0 = ground floor, -1 = basement")}
        >
          <Input
            inputMode="numeric"
            autoFocus
            {...fieldA11y("floor-level", errors.level?.message)}
            {...form.register("level")}
          />
        </FormField>
        <FormField
          id="floor-label"
          label={t("নাম", "Name")}
          error={errors.label?.message}
          hint={t("ঐচ্ছিক, যেমন: ছাদ, মেজানাইন", "Optional, e.g. Rooftop, Mezzanine")}
        >
          <Input
            {...fieldA11y("floor-label", errors.label?.message)}
            {...form.register("label")}
          />
        </FormField>
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={close}
          disabled={mutation.isPending}
        >
          {t("বাতিল", "Cancel")}
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending
            ? t("সংরক্ষণ হচ্ছে…", "Saving…")
            : floor
              ? t("সংরক্ষণ করুন", "Save")
              : t("যোগ করুন", "Add")}
        </Button>
      </DialogFooter>
    </form>
  );
}
