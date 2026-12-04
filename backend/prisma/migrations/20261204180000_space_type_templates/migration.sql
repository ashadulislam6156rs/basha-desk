CREATE TABLE "space_type_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "type" "space_type" NOT NULL,
    "name_bn" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "default_rent" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "default_service_charge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "space_type_templates_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "space_type_templates_rent_chk" CHECK ("default_rent" >= 0 AND "default_service_charge" >= 0)
);

CREATE UNIQUE INDEX "space_type_templates_tenant_id_code_key" ON "space_type_templates"("tenant_id", "code");
CREATE UNIQUE INDEX "space_type_templates_tenant_id_id_key" ON "space_type_templates"("tenant_id", "id");
CREATE INDEX "space_type_templates_tenant_id_is_active_idx" ON "space_type_templates"("tenant_id", "is_active");

ALTER TABLE "space_type_templates"
  ADD CONSTRAINT "space_type_templates_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "spaces" ADD COLUMN "space_type_template_id" UUID;
ALTER TABLE "spaces"
  ADD CONSTRAINT "spaces_tenant_id_space_type_template_id_fkey"
  FOREIGN KEY ("tenant_id", "space_type_template_id")
  REFERENCES "space_type_templates"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "spaces_tenant_id_space_type_template_id_idx" ON "spaces"("tenant_id", "space_type_template_id");

ALTER TABLE "space_type_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "space_type_templates" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "space_type_templates"
  USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
