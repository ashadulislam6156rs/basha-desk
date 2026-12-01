import { z } from "zod";

const optionalText = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(max).nullable().optional());

// সংক্ষিপ্ত কোড, যেমন "RV-01"; tenant এর ভেতরে ইউনিক, বড় হাতের অক্ষরে রাখা হয়
const code = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9_-]{0,19}$/, "1-20 chars: letters, digits, '-' or '_'")
    .nullable()
    .optional(),
);

const latitude = z.coerce.number().min(-90).max(90).nullable().optional();
const longitude = z.coerce.number().min(-180).max(180).nullable().optional();

const location = {
  division: optionalText(60),
  district: optionalText(60),
  upazila: optionalText(60),
  latitude,
  longitude,
  notes: optionalText(2000),
};

const bothOrNeither = (v: { latitude?: number | null; longitude?: number | null }) =>
  (v.latitude === undefined) === (v.longitude === undefined) &&
  (v.latitude === null) === (v.longitude === null);

export const propertyCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    code,
    address: z.string().trim().min(3).max(500),
    portfolioId: z.string().uuid().nullable().optional(),
    ...location,
  })
  .refine(bothOrNeither, { message: "Provide both latitude and longitude, or neither.", path: ["latitude"] });

export const propertyUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    code,
    address: z.string().trim().min(3).max(500).optional(),
    portfolioId: z.string().uuid().nullable().optional(),
    ...location,
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "At least one field is required." })
  .refine(bothOrNeither, { message: "Provide both latitude and longitude, or neither.", path: ["latitude"] });

export const propertyListFilterSchema = z.object({
  status: z.enum(["active", "archived", "all"]).default("active"),
  district: z.string().trim().max(60).optional(),
  portfolioId: z.string().uuid().optional(),
});

export type PropertyCreateInput = z.infer<typeof propertyCreateSchema>;
export type PropertyUpdateInput = z.infer<typeof propertyUpdateSchema>;
export type PropertyListFilter = z.infer<typeof propertyListFilterSchema>;
