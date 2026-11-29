import { z } from "zod";

export const loginFormSchema = z.object({
  identifier: z.string().trim().min(3, "ইমেইল বা ফোন নম্বর দিন।"),
  password: z.string().min(1, "পাসওয়ার্ড দিন।"),
  tenantSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, "সঠিক workspace slug দিন।")
    .optional()
    .or(z.literal("")),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
