"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import { toLatinDigits } from "@/lib/format";
import { queryKeys } from "@/lib/query/query-keys";
import {
  createBuilding,
  createFloor,
  updateBuilding,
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
      `${min} থেকে ${max} এর মধ্যে পূর্ণসংখ্যা দিন`,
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

// ── Building ──

const buildingSchema = z
  .object({
    name: z.string().trim().min(1, "নাম দিন").max(80),
    floorsCount: intText(1, 200, true),
    autoCreateFloors: z.boolean(),
  })
  .refine((v) => !v.autoCreateFloors || v.floorsCount !== "", {
    message: "তলা বানাতে তলার সংখ্যা দিন",
    path: ["floorsCount"],
  });
type BuildingValues = z.infer<typeof buildingSchema>;

export function BuildingDialog({
  open,
  onOpenChange,
  propertyId,
  building,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  propertyId: string;
  building?: Building;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <BuildingForm
            propertyId={propertyId}
            building={building}
            close={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function BuildingForm({
  propertyId,
  building,
  close,
}: {
  propertyId: string;
  building?: Building;
  close: () => void;
}) {
  const form = useForm<BuildingValues>({
    resolver: zodResolver(buildingSchema),
    defaultValues: {
      name: building?.name ?? "",
      floorsCount: building?.floorsCount?.toString() ?? "",
      autoCreateFloors: !building,
    },
  });
  const { errors } = form.formState;
  const auto = useWatch({ control: form.control, name: "autoCreateFloors" });
  const onSaved = useSaved(
    propertyId,
    building ? "বিল্ডিং সংরক্ষণ হয়েছে" : "বিল্ডিং যোগ হয়েছে",
    close,
  );

  const mutation = useMutation({
    mutationFn: (v: BuildingValues) =>
      building
        ? updateBuilding(building.id, {
            name: v.name.trim(),
            floorsCount: toInt(v.floorsCount),
          })
        : createBuilding({
            propertyId,
            name: v.name.trim(),
            floorsCount: toInt(v.floorsCount),
            autoCreateFloors: v.autoCreateFloors,
          }),
    onSuccess: onSaved,
    onError: (e) =>
      showFormError(e, form.setError, ["name", "floorsCount"], {
        ERR_BUILDING_NAME_TAKEN: "name",
      }),
  });

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-5"
    >
      <DialogHeader>
        <DialogTitle>
          {building ? "বিল্ডিং সম্পাদনা" : "নতুন বিল্ডিং"}
        </DialogTitle>
        <DialogDescription>
          একটাই বাড়ি হলে একটা বিল্ডিং দিন; কমপ্লেক্সে একাধিক (যেমন ব্লক A, ব্লক
          B)।
        </DialogDescription>
      </DialogHeader>
      <FormField
        id="building-name"
        label="নাম"
        required
        error={errors.name?.message}
      >
        <Input
          placeholder="যেমন: মূল ভবন, ব্লক A"
          autoFocus
          {...fieldA11y("building-name", errors.name?.message)}
          {...form.register("name")}
        />
      </FormField>
      <FormField
        id="building-floors"
        label="তলার সংখ্যা"
        error={errors.floorsCount?.message}
      >
        <Input
          inputMode="numeric"
          placeholder="৬"
          {...fieldA11y("building-floors", errors.floorsCount?.message)}
          {...form.register("floorsCount")}
        />
      </FormField>
      {!building && (
        <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            {...form.register("autoCreateFloors")}
          />
          <span>
            <span className="font-medium">তলাগুলোও তৈরি করুন</span>
            <span className="block text-muted-foreground">
              {auto
                ? "১ তলা থেকে শুরু করে প্রতিটি তলা নিজে থেকে যোগ হবে; নিচতলা (০) বা বেসমেন্ট লাগলে পরে যোগ করুন।"
                : "তলা পরে একটা একটা করে যোগ করবেন।"}
            </span>
          </span>
        </label>
      )}
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={close}
          disabled={mutation.isPending}
        >
          বাতিল
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending
            ? "সংরক্ষণ হচ্ছে…"
            : building
              ? "সংরক্ষণ করুন"
              : "যোগ করুন"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ── Floor ──

const floorSchema = z.object({
  level: intText(-10, 200, false),
  label: z.string().trim().max(60),
});
type FloorValues = z.infer<typeof floorSchema>;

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
    floor ? "তলা সংরক্ষণ হয়েছে" : "তলা যোগ হয়েছে",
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
        <DialogTitle>{floor ? "তলা সম্পাদনা" : "নতুন তলা"}</DialogTitle>
        <DialogDescription>{building.name}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <FormField
          id="floor-level"
          label="তলা নম্বর"
          required
          error={errors.level?.message}
          hint="০ = নিচতলা, -১ = বেসমেন্ট"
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
          label="নাম"
          error={errors.label?.message}
          hint="ঐচ্ছিক, যেমন: ছাদ, মেজানাইন"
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
          বাতিল
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending
            ? "সংরক্ষণ হচ্ছে…"
            : floor
              ? "সংরক্ষণ করুন"
              : "যোগ করুন"}
        </Button>
      </DialogFooter>
    </form>
  );
}
