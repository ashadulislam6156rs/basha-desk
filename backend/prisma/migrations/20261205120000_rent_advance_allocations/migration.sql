ALTER TABLE "payment_allocations"
  ADD COLUMN "agreement_id" UUID,
  ADD COLUMN "target_period_start" DATE;

CREATE INDEX "payment_allocations_tenant_id_agreement_id_target_period_start_idx"
  ON "payment_allocations"("tenant_id", "agreement_id", "target_period_start");

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "payment_allocations_tenant_id_agreement_id_fkey"
  FOREIGN KEY ("tenant_id", "agreement_id")
  REFERENCES "agreements"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
