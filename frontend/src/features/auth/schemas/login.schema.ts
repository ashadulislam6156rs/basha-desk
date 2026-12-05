import { z } from "zod";
import { tr } from "@/lib/ui-language";

export const loginFormSchema = z.object({
  identifier: z.string().trim().min(3, { error: () => tr("ইমেইল বা ফোন নম্বর দিন।", "Enter your email or phone number.") }),
  password: z.string().min(1, { error: () => tr("পাসওয়ার্ড দিন।", "Enter your password.") }),
  tenantSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, { error: () => tr("সঠিক workspace slug দিন।", "Enter a valid workspace slug.") })
    .optional()
    .or(z.literal("")),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
