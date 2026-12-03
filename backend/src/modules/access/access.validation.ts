import { z } from "zod";
import { AppError } from "../../common/app-error.js";

const uuid = z.string().uuid();
const optionalContact = z.object({
  email: z.string().email().max(254).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
});

export const roleCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Z][A-Z0-9_]{2,50}$/),
  nameBn: z.string().trim().min(2).max(120),
  nameEn: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  baseRoleId: uuid.optional(),
  permissionCodes: z.array(z.string().trim().min(3).max(120)).min(1).max(200).optional(),
}).refine((value) => Boolean(value.baseRoleId || value.permissionCodes?.length), {
  message: "Choose a base role or at least one permission.",
  path: ["permissionCodes"],
});

export const roleUpdateSchema = z
  .object({
    nameBn: z.string().trim().min(2).max(120).optional(),
    nameEn: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    permissionCodes: z
      .array(z.string().trim().min(3).max(120))
      .min(1)
      .max(200)
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one role field is required.",
  });

export const memberAccessSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  roleId: uuid,
  scopeAll: z.boolean().default(false),
  propertyIds: z.array(uuid).max(500).default([]),
});

export const staffUserCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
  password: z.string().min(12).max(200),
  roleId: uuid,
  scopeAll: z.boolean().default(false),
  propertyIds: z.array(uuid).max(500).default([]),
}).refine((value) => Boolean(value.email || value.phone), {
  message: "An email address or phone number is required.",
  path: ["email"],
});

export const memberStatusSchema = z.object({
  isActive: z.boolean(),
});

export const inviteCreateSchema = optionalContact
  .extend({
    roleId: uuid,
    scopeAll: z.boolean().default(false),
    propertyIds: z.array(uuid).max(500).default([]),
  })
  .refine((value) => Boolean(value.email || value.phone), {
    message: "An email address or phone number is required.",
    path: ["email"],
  });

export const inviteAcceptSchema = z.object({
  token: z.string().min(40).max(200),
  name: z.string().trim().min(2).max(120).optional(),
  // bcrypt ৭২ বাইটের পরের অংশ চুপচাপ বাদ দেয়, তাই লম্বা পাসওয়ার্ড প্রত্যাখ্যান
  password: z
    .string()
    .min(12)
    .max(200)
    .refine((p) => Buffer.byteLength(p, "utf8") <= 72, "Password must be at most 72 bytes."),
});

export type RoleCreateInput = z.infer<typeof roleCreateSchema>;
export type RoleUpdateInput = z.infer<typeof roleUpdateSchema>;
export type MemberAccessInput = z.infer<typeof memberAccessSchema>;
export type StaffUserCreateInput = z.infer<typeof staffUserCreateSchema>;
export type MemberStatusInput = z.infer<typeof memberStatusSchema>;
export type InviteCreateInput = z.infer<typeof inviteCreateSchema>;
export type InviteAcceptInput = z.infer<typeof inviteAcceptSchema>;

export function parseUuid(value: unknown, fieldName = "id") {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) {
    throw new AppError(
      422,
      "ERR_VALIDATION",
      "Validation Error",
      `${fieldName} must be a valid UUID.`,
    );
  }
  return parsed.data;
}

export function assertPasswordByteLength(password: string) {
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new AppError(
      422,
      "ERR_PASSWORD_TOO_LONG",
      "Validation Error",
      "Password must be at most 72 UTF-8 bytes.",
    );
  }
}
