import { z } from "zod";

// টাকা string হিসেবেও নেওয়া হয় (TRD: JSON এ string decimal); Decimal এ হিসাব service এ
const money = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^-?\d{1,12}(\.\d{1,2})?$/.test(v), "Up to 2 decimals");
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .transform((v) => new Date(`${v}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()), "Invalid date");

const line = z.object({
  chargeTypeId: z.string().uuid(),
  description: z.string().trim().min(1).max(200),
  quantity: money.default("1").refine((v) => Number(v) > 0, "Quantity must be positive"),
  // ঋণাত্মক = ছাড় (discount) line; invoice এর মোট ঋণাত্মক হতে পারে না
  unitAmount: money,
});

export const manualInvoiceCreateSchema = z
  .object({
    agreementId: z.string().uuid(),
    periodStart: date,
    periodEnd: date,
    dueDate: date,
    lines: z.array(line).min(1).max(50),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((v) => v.periodEnd >= v.periodStart, { message: "periodEnd must be on or after periodStart.", path: ["periodEnd"] });

export const manualInvoiceUpdateSchema = z
  .object({
    version: z.coerce.number().int().min(1),
    periodStart: date.optional(),
    periodEnd: date.optional(),
    dueDate: date.optional(),
    lines: z.array(line).min(1).max(50).optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((v) => Object.entries(v).some(([k, x]) => k !== "version" && x !== undefined), { message: "At least one field besides version is required." });

export const invoiceVersionSchema = z.object({ version: z.coerce.number().int().min(1) });
export const invoiceVoidSchema = z.object({ version: z.coerce.number().int().min(1), reason: z.string().trim().min(3).max(500) });

export const invoiceListFilterSchema = z.object({
  status: z.enum(["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID", "unpaid"]).optional(),
  propertyId: z.string().uuid().optional(),
  renterId: z.string().uuid().optional(),
  agreementId: z.string().uuid().optional(),
  // "2026-12" → সেই মাসের মেয়াদ
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
});

/** Staff চালিত generate: পুরো tenant বা এক চুক্তি, আজ পর্যন্ত বাকি মাসগুলো। */
export const generateSchema = z.object({ agreementId: z.string().uuid().optional() });

export type ManualInvoiceCreateInput = z.infer<typeof manualInvoiceCreateSchema>;
export type ManualInvoiceUpdateInput = z.infer<typeof manualInvoiceUpdateSchema>;
export type InvoiceListFilter = z.infer<typeof invoiceListFilterSchema>;
