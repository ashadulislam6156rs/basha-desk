import { z } from "zod";

const channels = z.array(z.enum(["IN_APP", "SMS", "EMAIL"])).min(1).max(3).transform((v) => [...new Set(v)]);

const base = {
  title: z.string().trim().min(3).max(150),
  body: z.string().trim().min(1).max(4000),
  audience: z.enum(["ALL", "PROPERTY", "SELECTED"]),
  propertyId: z.string().uuid().nullable().optional(),
  renterIds: z.array(z.string().uuid()).max(500).optional(),
  channels: channels.default(["IN_APP"]),
};

function audienceRules(v: { audience: string; propertyId?: string | null; renterIds?: string[] }, ctx: z.RefinementCtx) {
  if (v.audience === "PROPERTY" && !v.propertyId) ctx.addIssue({ code: "custom", path: ["propertyId"], message: "propertyId is required for a property notice." });
  if (v.audience === "SELECTED" && !v.renterIds?.length) ctx.addIssue({ code: "custom", path: ["renterIds"], message: "Choose at least one renter." });
}

export const noticeCreateSchema = z.object(base).superRefine(audienceRules);

export const noticeUpdateSchema = z
  .object({ title: base.title.optional(), body: base.body.optional(), channels: channels.optional(), propertyId: base.propertyId, renterIds: base.renterIds })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export const noticeListFilterSchema = z.object({
  propertyId: z.string().uuid().optional(),
  audience: z.enum(["ALL", "PROPERTY", "SELECTED"]).optional(),
  // true = পাঠানো, false = খসড়া
  sent: z.enum(["true", "false"]).optional().transform((v) => (v === undefined ? undefined : v === "true")),
});
