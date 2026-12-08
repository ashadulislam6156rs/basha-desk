import { z } from "zod";

export const depositListFilterSchema = z.object({
  propertyId: z.string().uuid().optional(),
  renterId: z.string().uuid().optional(),
  // true = শুধু যেগুলোতে ব্যালান্স আছে
  held: z.enum(["true", "false"]).optional().transform((v) => (v === undefined ? undefined : v === "true")),
});

export const depositAdjustSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive().max(1_000_000_000).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Up to 2 decimals"),
  reason: z.string().trim().max(300).optional(),
});
