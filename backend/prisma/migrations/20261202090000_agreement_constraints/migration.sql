-- =====================================================================================
-- Agreement ও Deposit এর ডাটা-স্তরের নিয়ম (05_Schema §4.3–4.6, §5.6; Plan P1-07, P2-07, P2-09)
-- অ্যাপ কোডেও একই নিয়ম আছে; এগুলো শেষ সুরক্ষা (bug বা সমান্তরাল request হলেও ভাঙবে না)।
-- =====================================================================================

-- ---------- agreements ----------
ALTER TABLE agreements
  ADD CONSTRAINT agreements_billing_day_chk CHECK (billing_day BETWEEN 1 AND 28),
  ADD CONSTRAINT agreements_due_days_chk CHECK (due_days BETWEEN 0 AND 60),
  ADD CONSTRAINT agreements_security_deposit_chk CHECK (security_deposit >= 0),
  ADD CONSTRAINT agreements_dates_chk CHECK (end_date IS NULL OR end_date >= start_date);

-- ---------- agreement_spaces: double-booking রোধ ----------
-- is_active = agreement ACTIVE/ENDING। একই space এ সক্রিয় দুটো চুক্তির তারিখ মিলে গেলে INSERT/UPDATE ব্যর্থ,
-- দুটো সমান্তরাল activate হলেও।
ALTER TABLE agreement_spaces
  ADD CONSTRAINT agreement_spaces_rent_chk CHECK (rent_amount >= 0),
  ADD CONSTRAINT agreement_spaces_dates_chk CHECK (to_date IS NULL OR to_date >= from_date),
  ADD CONSTRAINT agreement_spaces_no_overlap_active
    EXCLUDE USING gist (
      tenant_id WITH =,
      space_id WITH =,
      daterange(from_date, COALESCE(to_date, 'infinity'::date), '[]') WITH &&
    ) WHERE (is_active);

-- ---------- agreement_charges ----------
ALTER TABLE agreement_charges
  ADD CONSTRAINT agreement_charges_amount_chk CHECK (amount >= 0),
  ADD CONSTRAINT agreement_charges_dates_chk CHECK (end_date IS NULL OR end_date >= start_date);

-- ---------- deposits / deposit_transactions ----------
ALTER TABLE deposits
  ADD CONSTRAINT deposits_balance_chk CHECK (balance >= 0);

ALTER TABLE deposit_transactions
  ADD CONSTRAINT deposit_transactions_amount_chk CHECK (amount > 0);

-- Append-only: লেনদেন বদলানো/মোছা যায় না; ভুল হলে উল্টো লেনদেন দিন।
CREATE OR REPLACE FUNCTION forbid_update_delete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;

DROP TRIGGER IF EXISTS deposit_transactions_append_only ON deposit_transactions;
CREATE TRIGGER deposit_transactions_append_only
  BEFORE UPDATE OR DELETE ON deposit_transactions
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
