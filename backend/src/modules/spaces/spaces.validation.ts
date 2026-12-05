import { z } from "zod";
import { MANUAL_ACTIONS } from "./space-status.js";

const SPACE_TYPES = ["FLAT", "SHOP", "PARKING", "ROOM", "SEAT", "OTHER"] as const;
const SPACE_STATUSES = ["VACANT", "OCCUPIED", "RESERVED", "MAINTENANCE"] as const;

// "A-3B", "দোকান ৫", "P/12" — বাংলা অক্ষরও চলে; property র ভেতরে ইউনিক
const code = z
  .string()
  .trim()
  .min(1)
  .max(30)
  .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _\-/.#]*$/u, "Letters, digits, space, '-', '_', '/', '.', '#'");

const money = z.coerce
  .number()
  .min(0)
  .max(1_000_000_000)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "At most 2 decimals");

// বেডরুম, বাথরুম, মিটার নম্বর ইত্যাদি — ছোট flat অবজেক্ট
const attributes = z
  .record(z.string().trim().min(1).max(40), z.union([z.string().max(200), z.number(), z.boolean(), z.null()]))
  .refine((v) => Object.keys(v).length <= 30, "At most 30 attributes");

const placement = {
  buildingId: z.string().uuid().nullable().optional(),
  floorId: z.string().uuid().nullable().optional(),
};

export const spaceCreateSchema = z.object({
  propertyId: z.string().uuid(),
  code,
  type: z.enum(SPACE_TYPES),
  spaceTypeTemplateId: z.string().uuid().nullable().optional(),
  ...placement,
  areaSqft: z.coerce.number().positive().max(1_000_000).nullable().optional(),
  defaultRent: money.default(0),
  defaultServiceCharge: money.default(0),
  attributes: attributes.default({}),
});

const bulkEntry = z.object({
  spaceTypeTemplateId: z.string().uuid(),
  floorId: z.string().uuid().nullable(),
  codePrefix: z.string().trim().min(1).max(20).regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N}_\-/.#]*$/u),
  count: z.coerce.number().int().min(1).max(200),
  startNumber: z.coerce.number().int().min(0).max(999_999),
  suffixMode: z.enum(["number", "letter"]).default("number"),
  padding: z.coerce.number().int().min(1).max(6).default(2),
  areaSqft: z.coerce.number().positive().max(1_000_000).nullable().optional(),
  defaultRent: money.optional(),
  defaultServiceCharge: money.optional(),
  shopName: z.string().trim().max(200).optional(),
  spaceName: z.string().trim().max(200).optional(),
});

export const spaceBulkCreateSchema = z.object({
  propertyId: z.string().uuid(),
  buildingId: z.string().uuid(),
  entries: z.array(bulkEntry).min(1).max(30),
}).refine((value) => value.entries.reduce((sum, entry) => sum + entry.count, 0) <= 500, { message: "At most 500 spaces can be created in one setup.", path: ["entries"] });

export const spaceUpdateSchema = z
  .object({
    // optimistic concurrency: GET এ পাওয়া version; অন্য কেউ মাঝে বদলালে 409
    version: z.coerce.number().int().min(1),
    code: code.optional(),
    type: z.enum(SPACE_TYPES).optional(),
    spaceTypeTemplateId: z.string().uuid().nullable().optional(),
    ...placement,
    areaSqft: z.coerce.number().positive().max(1_000_000).nullable().optional(),
    defaultRent: money.optional(),
    defaultServiceCharge: money.optional(),
    attributes: attributes.optional(),
  })
  .refine((v) => Object.entries(v).some(([k, x]) => k !== "version" && x !== undefined), {
    message: "At least one field besides version is required.",
  });

export const spaceStatusChangeSchema = z.object({
  action: z.enum(MANUAL_ACTIONS),
  note: z.string().trim().max(500).optional(),
});

export const spaceListFilterSchema = z.object({
  propertyId: z.string().uuid().optional(),
  buildingId: z.string().uuid().optional(),
  floorId: z.string().uuid().optional(),
  status: z.enum(SPACE_STATUSES).optional(),
  type: z.enum(SPACE_TYPES).optional(),
  archived: z.enum(["active", "archived", "all"]).default("active"),
});

export type SpaceCreateInput = z.infer<typeof spaceCreateSchema>;
export type SpaceBulkCreateInput = z.infer<typeof spaceBulkCreateSchema>;
export type SpaceUpdateInput = z.infer<typeof spaceUpdateSchema>;
export type SpaceListFilter = z.infer<typeof spaceListFilterSchema>;
