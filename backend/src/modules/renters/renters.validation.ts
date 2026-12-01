import { z } from "zod";
import { normalizeNid } from "../../lib/nid-crypto.js";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const asciiDigits = (v: string) => v.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

/**
 * ফোন E.164 এ: বাংলাদেশি মোবাইল (01XXXXXXXXX, 8801…, +8801…) → +8801XXXXXXXXX।
 * বিদেশি নম্বর শুধু '+' দিয়ে শুরু হলে (৮-১৫ সংখ্যা)।
 */
export function normalizePhone(raw: string): string | null {
  const v = asciiDigits(raw).replace(/[\s()-]/g, "");
  const bd = v.match(/^(?:\+?88)?(01[3-9]\d{8})$/);
  if (bd) return `+88${bd[1]}`;
  if (/^\+[1-9]\d{7,14}$/.test(v) && !v.startsWith("+88")) return v;
  return null;
}

const phone = z.string().transform((v, ctx) => normalizePhone(v) ?? (ctx.addIssue({ code: "custom", message: "Enter a valid mobile number (e.g. 01712345678)." }), z.NEVER));
const optionalPhone = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), phone.nullable().optional());

const nid = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z
    .string()
    .transform((v, ctx) => normalizeNid(v) ?? (ctx.addIssue({ code: "custom", message: "NID must be 10, 13 or 17 digits." }), z.NEVER))
    .nullable()
    .optional(),
);

const text = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(max).nullable().optional());

const fields = {
  email: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().toLowerCase().email().max(254).nullable().optional()),
  nid,
  addressPermanent: text(500),
  occupation: text(120),
  emergencyName: text(120),
  emergencyPhone: optionalPhone,
  notes: text(2000),
};

export const renterCreateSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone,
  ...fields,
});

export const renterUpdateSchema = z
  .object({
    fullName: z.string().trim().min(2).max(160).optional(),
    phone: phone.optional(),
    ...fields,
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "At least one field is required." });

export const renterListFilterSchema = z.object({
  // active = এখন চলমান agreement আছে; none = কোনো agreement নেই; all = সব
  occupancy: z.enum(["all", "active", "none"]).default("all"),
  propertyId: z.string().uuid().optional(),
});

export type RenterCreateInput = z.infer<typeof renterCreateSchema>;
export type RenterUpdateInput = z.infer<typeof renterUpdateSchema>;
export type RenterListFilter = z.infer<typeof renterListFilterSchema>;
