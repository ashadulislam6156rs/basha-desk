-- =====================================================================================
-- Invoice এর ডাটা-স্তরের নিয়ম (05_Schema §5.1–5.3, TRD §2.5; Plan P2-11, P2-13, P2-14)
-- =====================================================================================

-- ---------- টাকার CHECK ----------
ALTER TABLE invoices
  ADD CONSTRAINT invoices_total_chk CHECK (total >= 0 AND subtotal >= 0),
  ADD CONSTRAINT invoices_paid_chk CHECK (paid_amount >= 0 AND paid_amount <= total),
  ADD CONSTRAINT invoices_period_chk CHECK (period_end >= period_start),
  -- DRAFT ছাড়া সবকিছুর নম্বর ও issue তারিখ থাকতে হবে
  ADD CONSTRAINT invoices_issued_has_number_chk CHECK (status = 'DRAFT' OR (number IS NOT NULL AND issue_date IS NOT NULL));

-- ---------- অটো invoice একবারই (agreement + মেয়াদ), VOID বাদে ----------
CREATE UNIQUE INDEX invoices_auto_once_per_period
  ON invoices (tenant_id, agreement_id, period_start)
  WHERE source = 'AUTO' AND status <> 'VOID';

-- বকেয়া খোঁজার ইনডেক্স (overdue job, arrears)
CREATE INDEX invoices_open_due_idx
  ON invoices (tenant_id, due_date)
  WHERE status IN ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE');

-- ---------- Immutability: issue হওয়ার পর টাকা/মেয়াদ/পক্ষ বদলানো যায় না ----------
-- বদলানো যায় শুধু: status, paid_amount (payment allocation), void_* , notes, version, updated_at
CREATE OR REPLACE FUNCTION invoices_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'DRAFT' THEN
      RAISE EXCEPTION 'invoice % is issued and cannot be deleted: void it instead', OLD.id;
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status <> 'DRAFT' AND (
       NEW.subtotal IS DISTINCT FROM OLD.subtotal
    OR NEW.total IS DISTINCT FROM OLD.total
    OR NEW.period_start IS DISTINCT FROM OLD.period_start
    OR NEW.period_end IS DISTINCT FROM OLD.period_end
    OR NEW.agreement_id IS DISTINCT FROM OLD.agreement_id
    OR NEW.renter_id IS DISTINCT FROM OLD.renter_id
    OR NEW.property_id IS DISTINCT FROM OLD.property_id
    OR NEW.number IS DISTINCT FROM OLD.number
    OR NEW.issue_date IS DISTINCT FROM OLD.issue_date
    OR NEW.due_date IS DISTINCT FROM OLD.due_date
    OR NEW.currency IS DISTINCT FROM OLD.currency
    OR NEW.source IS DISTINCT FROM OLD.source
  ) THEN
    RAISE EXCEPTION 'invoice % is issued and immutable: void it and create a new one', OLD.id;
  END IF;

  IF OLD.status = 'VOID' AND NEW.status <> 'VOID' THEN
    RAISE EXCEPTION 'invoice % is void and cannot be reopened', OLD.id;
  END IF;
  IF NEW.status = 'DRAFT' AND OLD.status <> 'DRAFT' THEN
    RAISE EXCEPTION 'invoice % cannot return to draft', OLD.id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS invoices_guard ON invoices;
CREATE TRIGGER invoices_guard
  BEFORE UPDATE OR DELETE ON invoices
  FOR EACH ROW EXECUTE FUNCTION invoices_guard();

-- ---------- Invoice lines: শুধু DRAFT invoice এর line যোগ/বদল/মোছা ----------
CREATE OR REPLACE FUNCTION invoice_lines_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  inv_status invoice_status;
BEGIN
  SELECT status INTO inv_status FROM invoices
   WHERE id = COALESCE(NEW.invoice_id, OLD.invoice_id);
  IF inv_status IS DISTINCT FROM 'DRAFT' THEN
    RAISE EXCEPTION 'invoice lines are immutable once the invoice is issued';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;

DROP TRIGGER IF EXISTS invoice_lines_guard ON invoice_lines;
CREATE TRIGGER invoice_lines_guard
  BEFORE INSERT OR UPDATE OR DELETE ON invoice_lines
  FOR EACH ROW EXECUTE FUNCTION invoice_lines_guard();

-- ---------- invoice_counters ----------
ALTER TABLE invoice_counters
  ADD CONSTRAINT invoice_counters_value_chk CHECK (last_value >= 0);
