-- Platform subscription offers / campaigns
CREATE TYPE "offer_type" AS ENUM ('PERCENT', 'FIXED');
CREATE TYPE "offer_duration" AS ENUM ('ONCE', 'MONTHS', 'FOREVER');
CREATE TYPE "offer_redemption_status" AS ENUM ('ACTIVE', 'EXHAUSTED', 'REVOKED');

CREATE TABLE "offers" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "code" TEXT,
  "type" "offer_type" NOT NULL,
  "value" DECIMAL(14,2) NOT NULL,
  "duration" "offer_duration" NOT NULL DEFAULT 'ONCE',
  "duration_months" INTEGER,
  "auto_apply" BOOLEAN NOT NULL DEFAULT false,
  "starts_at" TIMESTAMPTZ(6) NOT NULL,
  "ends_at" TIMESTAMPTZ(6),
  "max_redemptions" INTEGER,
  "per_tenant_limit" INTEGER NOT NULL DEFAULT 1,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "offers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "offers_value_chk" CHECK ("value" > 0 AND ("type" <> 'PERCENT' OR "value" <= 100)),
  CONSTRAINT "offers_duration_chk" CHECK (("duration" = 'MONTHS') = ("duration_months" IS NOT NULL AND "duration_months" > 0)),
  CONSTRAINT "offers_window_chk" CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at"),
  CONSTRAINT "offers_limits_chk" CHECK ("per_tenant_limit" >= 1 AND ("max_redemptions" IS NULL OR "max_redemptions" >= 1))
);
CREATE UNIQUE INDEX "offers_code_key" ON "offers"("code");
CREATE INDEX "offers_is_active_starts_at_ends_at_idx" ON "offers"("is_active", "starts_at", "ends_at");

CREATE TABLE "offer_plans" (
  "offer_id" UUID NOT NULL,
  "plan_id" UUID NOT NULL,
  CONSTRAINT "offer_plans_pkey" PRIMARY KEY ("offer_id", "plan_id")
);
ALTER TABLE "offer_plans" ADD CONSTRAINT "offer_plans_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "offer_plans" ADD CONSTRAINT "offer_plans_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "offer_redemptions" (
  "id" UUID NOT NULL,
  "offer_id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "subscription_id" UUID NOT NULL,
  "source" TEXT NOT NULL,
  "status" "offer_redemption_status" NOT NULL DEFAULT 'ACTIVE',
  "months_used" INTEGER NOT NULL DEFAULT 0,
  "discount_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "offer_redemptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "offer_redemptions_offer_id_subscription_id_key" ON "offer_redemptions"("offer_id", "subscription_id");
CREATE INDEX "offer_redemptions_tenant_id_idx" ON "offer_redemptions"("tenant_id");
CREATE INDEX "offer_redemptions_offer_id_status_idx" ON "offer_redemptions"("offer_id", "status");
ALTER TABLE "offer_redemptions" ADD CONSTRAINT "offer_redemptions_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "offer_redemptions" ADD CONSTRAINT "offer_redemptions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "offer_redemptions" ADD CONSTRAINT "offer_redemptions_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "platform_invoices"
  ADD COLUMN "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "discount_months" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "offer_redemption_id" UUID,
  ADD COLUMN "offer_name" TEXT,
  ADD COLUMN "offer_code" TEXT;
UPDATE "platform_invoices" SET "subtotal" = "amount";
ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_offer_redemption_id_fkey" FOREIGN KEY ("offer_redemption_id") REFERENCES "offer_redemptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
