import { z } from "zod";

const money = z.coerce
  .number()
  .min(0)
  .max(1_000_000_000)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "At most 2 decimals");
const positiveMoney = money.refine((v) => v > 0, "Must be greater than 0");

// "2026-12-01" → Date (UTC মধ্যরাত)
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .transform((v) => new Date(`${v}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()), "Invalid date");

const spaceLine = z.object({
  spaceId: z.string().uuid(),
  // না দিলে space এর defaultRent
  rentAmount: money.optional(),
});

const chargeLine = z.object({
  chargeTypeId: z.string().uuid(),
  amount: money,
  frequency: z.enum(["MONTHLY", "QUARTERLY", "YEARLY", "ONE_TIME"]).default("MONTHLY"),
  description: z.string().trim().max(200).nullable().optional(),
  // না দিলে agreement এর startDate
  startDate: date.optional(),
  endDate: date.nullable().optional(),
});

const depositReceipt = z.object({
  amount: positiveMoney,
  method: z.enum(["CASH", "BKASH", "NAGAD", "ROCKET", "BANK", "CARD", "OTHER"]),
  reference: z.string().trim().max(120).optional(),
});

const terms = {
  startDate: date,
  endDate: date.nullable().optional(),
  billingDay: z.coerce.number().int().min(1).max(28).default(1),
  dueDays: z.coerce.number().int().min(0).max(60).default(7),
  securityDeposit: money.default(0),
  notes: z.string().trim().max(2000).nullable().optional(),
};

const datesInOrder = (v: { startDate?: Date; endDate?: Date | null }) => !v.startDate || !v.endDate || v.endDate >= v.startDate;
const uniqueSpaces = (v: { spaces?: { spaceId: string }[] }) => !v.spaces || new Set(v.spaces.map((s) => s.spaceId)).size === v.spaces.length;

export const agreementCreateSchema = z
  .object({
    renterId: z.string().uuid(),
    spaces: z.array(spaceLine).min(1).max(50),
    charges: z.array(chargeLine).max(30).default([]),
    ...terms,
  })
  .refine(datesInOrder, { message: "endDate must be on or after startDate.", path: ["endDate"] })
  .refine(uniqueSpaces, { message: "A space is listed twice.", path: ["spaces"] });

/** Draft terms update; active agreements accept an effective date and new terms. */
export const agreementUpdateSchema = z
  .object({
    version: z.coerce.number().int().min(1),
    effectiveDate: date.optional(),
    renterId: z.string().uuid().optional(),
    spaces: z.array(spaceLine).min(1).max(50).optional(),
    charges: z.array(chargeLine).max(30).optional(),
    startDate: date.optional(),
    endDate: date.nullable().optional(),
    billingDay: z.coerce.number().int().min(1).max(28).optional(),
    dueDays: z.coerce.number().int().min(0).max(60).optional(),
    securityDeposit: money.optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((v) => Object.entries(v).some(([k, x]) => k !== "version" && x !== undefined), { message: "At least one field besides version is required." })
  .refine(datesInOrder, { message: "endDate must be on or after startDate.", path: ["endDate"] })
  .refine(uniqueSpaces, { message: "A space is listed twice.", path: ["spaces"] });

export const agreementActivateSchema = z.object({
  version: z.coerce.number().int().min(1),
  // activate এর সময় deposit (পুরো বা আংশিক) হাতে পেলে
  depositReceived: depositReceipt.optional(),
});

export const agreementNoticeSchema = z.object({
  version: z.coerce.number().int().min(1),
  plannedEndDate: date,
  note: z.string().trim().max(500).optional(),
});

export const agreementEndSchema = z.object({
  version: z.coerce.number().int().min(1),
  moveOutDate: date,
  note: z.string().trim().max(500).optional(),
});

export const agreementCancelSchema = z.object({
  version: z.coerce.number().int().min(1),
  reason: z.string().trim().min(3).max(500),
});

export const agreementVersionSchema = z.object({ version: z.coerce.number().int().min(1) });

export const agreementListFilterSchema = z.object({
  status: z.enum(["DRAFT", "ACTIVE", "ENDING", "ENDED", "CANCELLED", "running"]).optional(),
  propertyId: z.string().uuid().optional(),
  renterId: z.string().uuid().optional(),
  spaceId: z.string().uuid().optional(),
});

/** চলমান চুক্তিতে নতুন recurring charge */
export const chargeAddSchema = chargeLine;
export const chargeEndSchema = z.object({ endDate: date });

/** Deposit লেনদেন। ADJUSTED (invoice এর বিপরীতে) Billing module এর সাথে আসবে। */
export const depositTxnSchema = z
  .object({
    type: z.enum(["RECEIVED", "REFUNDED", "FORFEITED"]),
    amount: positiveMoney,
    method: z.enum(["CASH", "BKASH", "NAGAD", "ROCKET", "BANK", "CARD", "OTHER"]).optional(),
    reference: z.string().trim().max(120).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.type === "FORFEITED" || !!v.method, { message: "method is required.", path: ["method"] })
  .refine((v) => v.type === "RECEIVED" || !!v.reason, { message: "reason is required for refunds and forfeits.", path: ["reason"] });

export const chargeTypeCreateSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_]{1,29}$/),
  nameBn: z.string().trim().min(1).max(80),
  nameEn: z.string().trim().min(1).max(80),
  category: z.enum(["RENT", "SERVICE_CHARGE", "ELECTRICITY", "GAS", "WATER", "PARKING", "LATE_FEE", "OTHER"]).default("OTHER"),
  isTaxable: z.boolean().default(false),
});
export const chargeTypeUpdateSchema = z
  .object({
    nameBn: z.string().trim().min(1).max(80).optional(),
    nameEn: z.string().trim().min(1).max(80).optional(),
    isTaxable: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "At least one field is required." });

export type AgreementCreateInput = z.infer<typeof agreementCreateSchema>;
export type AgreementUpdateInput = z.infer<typeof agreementUpdateSchema>;
export type AgreementActivateInput = z.infer<typeof agreementActivateSchema>;
export type AgreementListFilter = z.infer<typeof agreementListFilterSchema>;
export type ChargeLineInput = z.infer<typeof chargeLine>;
export type DepositTxnInput = z.infer<typeof depositTxnSchema>;
