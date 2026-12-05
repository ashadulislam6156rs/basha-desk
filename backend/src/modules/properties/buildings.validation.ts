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

// এক সম্পত্তি = এক ভবন: সম্পত্তির মূল building এ একবারে তলা সাজানো
export const floorSetupSchema = z
  .object({
    propertyId: z.string().uuid(),
    floorsAbove: z.coerce.number().int().min(0).max(200),
    ground: z.boolean().default(true),
    basements: z.coerce.number().int().min(0).max(10),
  })
  .refine((v) => v.floorsAbove > 0 || v.ground || v.basements > 0, { message: "Add at least one floor.", path: ["floorsAbove"] });

export type FloorSetupInput = z.infer<typeof floorSetupSchema>;
export type BuildingCreateInput = z.infer<typeof buildingCreateSchema>;
export type BuildingUpdateInput = z.infer<typeof buildingUpdateSchema>;
export type FloorCreateInput = z.infer<typeof floorCreateSchema>;
export type FloorUpdateInput = z.infer<typeof floorUpdateSchema>;
