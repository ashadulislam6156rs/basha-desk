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
import { formatNumber, toLatinDigits } from "@/lib/format";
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

// ── তলা setup (এক সম্পত্তি = এক ভবন) ──

const setupSchema = z
  .object({
    floorsAbove: intText(0, 200, false),
    ground: z.boolean(),
    basements: intText(0, 10, false),
  })
  .refine((v) => toInt(v.floorsAbove)! > 0 || v.ground || toInt(v.basements)! > 0, {
    message: "অন্তত একটি তলা দিন",
    path: ["floorsAbove"],
  });
type SetupValues = z.infer<typeof setupSchema>;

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
      toast.success(result.created ? `${formatNumber(result.created)}টি তলা যোগ হয়েছে` : "নতুন কোনো তলা লাগেনি, সব আগে থেকেই আছে");
      close();
    },
    onError: (e) => showFormError(e, form.setError, ["floorsAbove", "basements"]),
  });

  const n = (v: string) => {
    const x = Number(toLatinDigits(v.trim()));
    return Number.isInteger(x) && x > 0 ? x : 0;
  };
  const summary = [
    n(above) && `১–${formatNumber(n(above))} তলা`,
    ground && "নিচতলা",
    n(basements) && `${formatNumber(n(basements))}টি বেসমেন্ট`,
  ].filter(Boolean);

  return (
    <form noValidate onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-5">
      <DialogHeader>
        <DialogTitle>তলা সাজান</DialogTitle>
        <DialogDescription>
          ভবনে কয়টা তলা আছে দিন; সব তলা একবারে তৈরি হবে। আগে থেকে থাকা তলা ও তার জায়গা অপরিবর্তিত থাকবে।
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="setup-above" label="উপরের তলা" required error={errors.floorsAbove?.message} hint="নিচতলা বাদে, যেমন ৯">
          <Input inputMode="numeric" autoFocus placeholder="৯" {...fieldA11y("setup-above", errors.floorsAbove?.message)} {...form.register("floorsAbove")} />
        </FormField>
        <FormField id="setup-basements" label="বেসমেন্ট" error={errors.basements?.message} hint="না থাকলে ০">
          <Input inputMode="numeric" placeholder="০" {...fieldA11y("setup-basements", errors.basements?.message)} {...form.register("basements")} />
        </FormField>
      </div>
      <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-primary" {...form.register("ground")} />
        <span>
          <span className="font-medium">নিচতলা (Ground floor) আছে</span>
          <span className="block text-muted-foreground">দোকান, পার্কিং বা গার্ড রুম থাকলে টিক দিন।</span>
        </span>
      </label>
      {summary.length > 0 && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">তৈরি হবে: {summary.join(" + ")}</p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>
          বাতিল
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "তৈরি হচ্ছে…" : "তলা তৈরি করুন"}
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
        <DialogDescription>
          ০ = নিচতলা, ১ = ১ তলা, -১ = বেসমেন্ট ১। ছাদ বা মেজানাইনের মতো আলাদা তলাও এখানে যোগ করুন।
        </DialogDescription>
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
