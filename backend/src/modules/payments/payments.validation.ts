import { z } from "zod";

const method = z.enum(["CASH", "BKASH", "NAGAD", "ROCKET", "BANK", "CARD", "OTHER"]);
const amount = z.coerce.number().positive().max(1_000_000_000).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Up to 2 decimals");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).transform((v) => new Date(`${v}T00:00:00Z`));

export const paymentListFilterSchema = z.object({
  renterId: z.string().uuid().optional(),
  propertyId: z.string().uuid().optional(),
  method: method.optional(),
  status: z.enum(["RECORDED", "VOID"]).optional(),
  from: day.optional(),
  to: day.optional(),
});

export const paymentCreateSchema = z.object({
  agreementId: z.string().uuid(),
  invoiceId: z.string().uuid().optional(),
  amount,
  method,
  reference: z.string().trim().max(120).optional(),
  paidAt: z.coerce.date().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const paymentVoidSchema = z.object({ reason: z.string().trim().min(3).max(300) });
