import { z } from "zod";

export const buildingCreateSchema = z
  .object({
    propertyId: z.string().uuid(),
    name: z.string().trim().min(1).max(80),
    floorsCount: z.coerce.number().int().min(1).max(200).nullable().optional(),
    // true হলে floorsCount অনুযায়ী ১..N তলা নিজে তৈরি হয় (পরে আলাদা করে বদলানো যায়)
    autoCreateFloors: z.boolean().default(false),
  })
  .refine((v) => !v.autoCreateFloors || !!v.floorsCount, {
    message: "floorsCount is required when autoCreateFloors is true.",
    path: ["floorsCount"],
  });

export const buildingUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    floorsCount: z.coerce.number().int().min(1).max(200).nullable().optional(),
  })
  .refine((v) => v.name !== undefined || v.floorsCount !== undefined, { message: "At least one field is required." });

// level: ০ = নিচতলা (ground), ঋণাত্মক = বেসমেন্ট
export const floorCreateSchema = z.object({
  buildingId: z.string().uuid(),
  level: z.coerce.number().int().min(-10).max(200),
  label: z.string().trim().max(60).nullable().optional(),
});

export const floorUpdateSchema = z
  .object({
    level: z.coerce.number().int().min(-10).max(200).optional(),
    label: z.string().trim().max(60).nullable().optional(),
  })
  .refine((v) => v.level !== undefined || v.label !== undefined, { message: "At least one field is required." });

export type BuildingCreateInput = z.infer<typeof buildingCreateSchema>;
export type BuildingUpdateInput = z.infer<typeof buildingUpdateSchema>;
export type FloorCreateInput = z.infer<typeof floorCreateSchema>;
export type FloorUpdateInput = z.infer<typeof floorUpdateSchema>;
