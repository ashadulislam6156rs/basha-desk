import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { AppError } from "../../common/app-error.js";
import { env } from "../../config/env.js";
import { prisma } from "../../db/prisma.js";
import { addMonths } from "../platform-billing/subscription-lifecycle.js";
import { assignOwner, seedTenantDefaults } from "./tenant-defaults.js";

// Subdomain নিয়ম (AppFlow §2.2): ৩-৩০ অক্ষর, a-z 0-9 -, শুরু/শেষে - নয়
export const SlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/, "3-30 chars: a-z, 0-9, '-' (not at start/end)");

export const ProvisionTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: SlugSchema,
  planCode: z.string().trim().toUpperCase().min(2).max(40),
  owner: z
    .object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().toLowerCase().email().max(254).optional(),
      phone: z
        .string()
        .transform((v) => v.replace(/[\s()-]/g, ""))
        .pipe(z.string().regex(/^\+?\d{10,15}$/))
        .optional(),
      // Self-signup এ Owner নিজে দেয়। Platform Admin তৈরি করলে বাদ দিন:
      // তখন Owner এর কাছে পাঠানোর জন্য একটা account-setup লিংক ফেরত আসে।
      password: z
        .string()
        .min(12)
        .max(72)
        .refine((p) => !bcrypt.truncates(p), "Password exceeds bcrypt's 72-byte limit.")
        .optional(),
    })
    .refine((o) => o.email || o.phone, { message: "Owner needs an email or phone." }),
});
export type ProvisionTenantInput = z.infer<typeof ProvisionTenantSchema>;

export type ProvisionSource =
  | { kind: "platform_admin"; platformUserId: string; ip?: string; requestId: string }
  | { kind: "self_signup"; ip?: string; requestId: string };

/** Trial ends TENANT_TRIAL_MONTHS calendar months after creation (default 12 = 1 year). */
export function trialEndFrom(start: Date, months = env.TENANT_TRIAL_MONTHS) {
  return addMonths(start, months);
}

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * পাসওয়ার্ডহীন Owner এর জন্য account-setup invite (invitedBy = Owner নিজে)।
 * access.service.acceptStaffInvite এটা চিনে নতুন user না বানিয়ে পাসওয়ার্ড সেট করে।
 * আগের pending setup invite revoke হয়, তাই লিংক নতুন করে দিলে পুরনোটা অচল।
 */
export async function createOwnerSetupInvite(
  tx: Prisma.TransactionClient,
  tenantId: string,
  hostname: string,
  owner: { id: string; email: string | null; phone: string | null },
  ttlHours = env.OWNER_SETUP_TTL_HOURS,
) {
  const ownerRole = await tx.role.findFirstOrThrow({
    where: { tenantId: null, code: "OWNER", isSystem: true },
    select: { id: true },
  });
  await tx.invite.updateMany({
    where: {
      tenantId,
      invitedById: owner.id,
      email: owner.email,
      phone: owner.phone,
      status: "PENDING",
      role: { code: "OWNER" },
    },
    data: { status: "REVOKED" },
  });
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  await tx.invite.create({
    data: {
      tenantId,
      invitedById: owner.id,
      email: owner.email,
      phone: owner.phone,
      roleId: ownerRole.id,
      scopeAll: true,
      tokenHash: tokenHash(token),
      expiresAt,
    },
  });
  const localSlug = hostname.endsWith(`.${env.TENANT_BASE_DOMAIN}`)
    ? hostname.slice(0, -(`.${env.TENANT_BASE_DOMAIN}`).length)
    : null;
  const protocol = env.NODE_ENV === "production" ? "https" : "http";
  const origin = env.NODE_ENV === "production"
    ? `${protocol}://${hostname}`
    : env.CORS_ORIGIN.split(",")[0].trim().replace(/\/$/, "");
  const query = new URLSearchParams({ flow: "owner" });
  if (env.NODE_ENV === "development" && localSlug) query.set("workspace", localSlug);
  return {
    setupUrl: `${origin}/accept-invite?${query.toString()}#${token}`,
    acceptEndpoint: "/api/v1/access/invites/accept",
    expiresAt,
    delivery: "manual" as const,
  };
}

export async function checkSlugAvailability(rawSlug: string) {
  const parsed = SlugSchema.safeParse(rawSlug);
  if (!parsed.success) return { slug: rawSlug, available: false, reason: "invalid" as const };
  const slug = parsed.data;
  const [reserved, held, taken] = await Promise.all([
    prisma.reservedSlug.findUnique({ where: { slug } }),
    prisma.slugReservation.findFirst({ where: { slug, reservedUntil: { gt: new Date() } } }),
    prisma.tenant.findUnique({ where: { slug }, select: { id: true } }),
  ]);
  if (reserved || held) return { slug, available: false, reason: "reserved" as const };
  if (taken) return { slug, available: false, reason: "taken" as const };
  return { slug, available: true, reason: null };
}

/**
 * Provision a new tenant workspace (05_Schema §13.4) in ONE transaction:
 *   tenant(PROVISIONING) + subdomain + subscription(TRIALING, ১ বছর)
 *   → defaults → owner user + OWNER membership → status READY.
 * কোনো ধাপ ব্যর্থ হলে পুরোটাই rollback হয়, তাই অর্ধেক-তৈরি tenant থাকে না।
 */
export async function provisionTenant(input: ProvisionTenantInput, source: ProvisionSource) {
  const availability = await checkSlugAvailability(input.slug);
  if (!availability.available) {
    throw new AppError(
      409,
      availability.reason === "taken" ? "ERR_SLUG_TAKEN" : "ERR_SLUG_RESERVED",
      "Conflict",
      availability.reason === "taken"
        ? "This subdomain is already taken."
        : "This subdomain cannot be used.",
    );
  }

  const plan = await prisma.plan.findUnique({ where: { code: input.planCode } });
  if (!plan?.isActive) {
    throw new AppError(404, "ERR_PLAN_NOT_FOUND", "Not Found", "The selected plan is unavailable.");
  }

  const passwordHash = input.owner.password ? await bcrypt.hash(input.owner.password, 12) : null;
  const now = new Date();
  const trialEndsAt = trialEndFrom(now);
  const hostname = `${input.slug}.${env.TENANT_BASE_DOMAIN}`;

  try {
    return await prisma.$transaction(
      async (tx) => {
        // Same-slug signups race → একটাই জিতবে
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`slug:${input.slug}`}, 0))`;

        const tenant = await tx.tenant.create({
          data: { slug: input.slug, name: input.name, status: "PROVISIONING" },
        });
        await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenant.id}, true)`;

        await tx.tenantDomain.create({
          data: {
            tenantId: tenant.id,
            hostname,
            type: "SUBDOMAIN",
            isPrimary: true,
            verificationStatus: "VERIFIED",
            sslStatus: "ACTIVE",
          },
        });

        const subscription = await tx.subscription.create({
          data: {
            tenantId: tenant.id,
            planId: plan.id,
            status: "TRIALING",
            trialEndsAt,
            currentPeriodStart: now,
            currentPeriodEnd: trialEndsAt,
          },
        });

        await seedTenantDefaults(tx, tenant.id);

        const owner = await tx.user.create({
          data: {
            tenantId: tenant.id,
            kind: "STAFF",
            name: input.owner.name,
            email: input.owner.email,
            phone: input.owner.phone,
            passwordHash,
          },
          select: { id: true, name: true, email: true, phone: true },
        });
        await assignOwner(tx, tenant.id, owner.id);
        const ownerSetup = passwordHash
          ? null
          : await createOwnerSetupInvite(tx, tenant.id, hostname, {
              id: owner.id,
              email: owner.email,
              phone: owner.phone,
            });

        const ready = await tx.tenant.update({
          where: { id: tenant.id },
          data: { status: "READY" },
          select: { id: true, slug: true, name: true, status: true, createdAt: true },
        });

        if (source.kind === "platform_admin") {
          await tx.platformAuditLog.create({
            data: {
              platformUserId: source.platformUserId,
              action: "platform.tenant.create",
              entityType: "tenant",
              entityId: tenant.id,
              after: { slug: input.slug, planCode: plan.code, trialEndsAt: trialEndsAt.toISOString() },
              ip: source.ip,
              requestId: source.requestId,
            },
          });
        }

        return {
          tenant: ready,
          hostname,
          owner,
          ownerSetup,
          subscription: {
            id: subscription.id,
            planCode: plan.code,
            status: subscription.status,
            trialEndsAt: subscription.trialEndsAt,
          },
        };
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError(409, "ERR_SLUG_TAKEN", "Conflict", "This subdomain is already taken.");
    }
    throw error;
  }
}
