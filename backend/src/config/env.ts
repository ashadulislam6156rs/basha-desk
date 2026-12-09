import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  DATABASE_URL: z.string().url(),
  DOCUMENT_STORAGE_DIR: z.string().min(1).default(".data/documents"),
  // ফাইল স্টোরেজ: local (ডিস্ক, ডিফল্ট) বা s3 (Neon Object Storage / R2 / MinIO / AWS S3)
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_ENDPOINT: z.string().url().optional(),
  STORAGE_REGION: z.string().min(1).default("auto"),
  STORAGE_BUCKET: z.string().min(1).optional(),
  STORAGE_ACCESS_KEY_ID: z.string().min(1).optional(),
  STORAGE_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  STORAGE_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  // একটা আপলোডের সর্বোচ্চ আকার (MB)
  UPLOAD_MAX_MB: z.coerce.number().int().min(1).max(50).default(10),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  PLATFORM_INVITE_ORIGIN: z.string().url().default("http://localhost:4000"),
  // Renter NID: AES-256-GCM (৩২ বাইট = ৬৪ hex)। না থাকলে NID সংরক্ষণ বন্ধ (503), বাকি সব চলে।
  NID_ENCRYPTION_KEY: z
    .string()
    .regex(/^[\da-fA-F]{64}$/)
    .optional(),
  // বর্তমান key এর নম্বর (ciphertext এ লেখা থাকে)। Key বদলালে নম্বর বাড়ান, পুরনোটা PREVIOUS এ রাখুন।
  NID_ENCRYPTION_KEY_ID: z.coerce.number().int().min(1).max(255).default(1),
  // পুরনো key গুলো (শুধু পড়ার জন্য): "1:<hex64>,2:<hex64>"
  NID_ENCRYPTION_PREVIOUS_KEYS: z
    .string()
    .default("")
    .transform((v, ctx) => {
      const keys = new Map<number, string>();
      for (const part of v
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean)) {
        const [id, hex] = part.split(":");
        if (
          !/^\d{1,3}$/.test(id ?? "") ||
          !/^[\da-fA-F]{64}$/.test(hex ?? "")
        ) {
          ctx.addIssue({
            code: "custom",
            message: "Use id:hex64 pairs separated by commas.",
          });
          return z.NEVER;
        }
        keys.set(Number(id), hex);
      }
      return keys;
    }),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  // Tenant subdomain এর base: {slug}.{TENANT_BASE_DOMAIN}
  TENANT_BASE_DOMAIN: z
    .string()
    .regex(/^[a-z0-9.-]+$/)
    .default("bashadesk.com"),
  // নতুন tenant এর trial কত মাস (তৈরির সময় থেকে)। ডিফল্ট ১ বছর।
  TENANT_TRIAL_MONTHS: z.coerce.number().int().min(0).max(36).default(12),
  // trial/মেয়াদ শেষে পুরো ব্যবহার চালু থাকবে এত দিন; তারপর workspace SUSPENDED
  TENANT_GRACE_DAYS: z.coerce.number().int().min(0).max(90).default(14),
  // মেয়াদ শেষের কত দিন আগে Owner কে রিমাইন্ডার (কমা দিয়ে)
  SUBSCRIPTION_REMINDER_DAYS: z
    .string()
    .default("30,7,1")
    .transform((v) =>
      [...new Set(v.split(",").map((d) => Number(d.trim())))]
        .filter((d) => Number.isInteger(d) && d > 0)
        .sort((a, b) => b - a),
    ),
  // পাসওয়ার্ডহীন Owner এর account setup লিংকের মেয়াদ (ঘণ্টা)
  OWNER_SETUP_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  API_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
});

const parsedEnv = EnvSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error(
    "Invalid environment configuration:",
    z.treeifyError(parsedEnv.error),
  );
  process.exit(1);
}

export const env = parsedEnv.data;
export const corsOrigins = new Set(
  env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
