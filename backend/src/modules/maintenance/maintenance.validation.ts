import { z } from "zod";

const priority = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);
const status = z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]);

export const maintenanceListFilterSchema = z.object({
  propertyId: z.string().uuid().optional(),
  spaceId: z.string().uuid().optional(),
  renterId: z.string().uuid().optional(),
  assignedToId: z.string().uuid().optional(),
  status: status.optional(),
  priority: priority.optional(),
  // true = OPEN / IN_PROGRESS (এখনো চলমান)
  active: z.enum(["true", "false"]).optional().transform((v) => (v === undefined ? undefined : v === "true")),
});

export const maintenanceCreateSchema = z.object({
  propertyId: z.string().uuid(),
  spaceId: z.string().uuid().nullable().optional(),
  renterId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().min(1).max(2000),
  priority: priority.default("MEDIUM"),
});

export const maintenanceUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().min(1).max(2000).optional(),
    priority: priority.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export const maintenanceStatusSchema = z.object({ status, note: z.string().trim().max(1000).optional() });
export const maintenanceAssignSchema = z.object({ assignedToId: z.string().uuid().nullable() });
export const maintenanceCommentSchema = z.object({ body: z.string().trim().min(1).max(2000) });
