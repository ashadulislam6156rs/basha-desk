import { z } from "zod";

const money = z.coerce.number().positive().max(1_000_000_000).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Up to 2 decimals");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").transform((v) => new Date(`${v}T00:00:00Z`)).refine((d) => !Number.isNaN(d.getTime()), "Invalid date");

export const expenseListFilterSchema = z.object({
  propertyId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  status: z.enum(["RECORDED", "VOID"]).optional(),
  from: day.optional(),
  to: day.optional(),
});

export const expenseSummaryFilterSchema = expenseListFilterSchema.pick({ propertyId: true, from: true, to: true });

export const expenseCreateSchema = z.object({
  // propertyId না দিলে "সাধারণ" খরচ (শুধু সব-property scope এর user)
  propertyId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid(),
  amount: money,
  expenseDate: day,
  description: z.string().trim().max(500).nullable().optional(),
});

export const expenseUpdateSchema = z
  .object({
    propertyId: z.string().uuid().nullable().optional(),
    categoryId: z.string().uuid().optional(),
    amount: money.optional(),
    expenseDate: day.optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export const expenseVoidSchema = z.object({ reason: z.string().trim().min(3).max(300) });

export const categoryCreateSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_]{1,29}$/),
  nameBn: z.string().trim().min(1).max(80),
  nameEn: z.string().trim().min(1).max(80),
});

export const categoryUpdateSchema = z
  .object({ nameBn: z.string().trim().min(1).max(80).optional(), nameEn: z.string().trim().min(1).max(80).optional(), isActive: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");
