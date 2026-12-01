-- =====================================================================================
-- Row-Level Security: tenant isolation (05_Schema.md §12, Plan P1-12)
--
-- প্রতিটি tenant-scoped টেবিলে ENABLE + FORCE RLS এবং
--   tenant_id = app_tenant_id()   (SELECT/INSERT/UPDATE/DELETE সবকিছুতে)
-- app_tenant_id() আসে transaction-local `set_config('app.tenant_id', <uuid>, true)` থেকে
-- (src/db/tenant-transaction.ts → withTenantTransaction)। Context না থাকলে NULL →
-- কোনো সারি মেলে না (fail-closed)।
--
-- রোল:
--   basha_app     (API/worker) : NOBYPASSRLS → এই নীতি মানতে বাধ্য
--   neondb_owner  (migration/seed): BYPASSRLS → seed/migration আটকায় না
--
-- RLS নেই (control plane, platform admin/host routing সব tenant জুড়ে পড়ে):
--   tenants, tenant_domains, subscriptions, platform_invoices, platform_payments,
--   support_access_grants, platform_audit_logs, tenant_usage_counters, plans,
--   plan_entitlements, permissions, reserved_slugs, slug_reservations, platform_*
-- নতুন tenant টেবিল যোগ করলে এখানে নীতি দিতে হবে; tests/tenant-isolation স্যুট
-- RLS-হীন tenant টেবিল পেলে ব্যর্থ হয়।
-- =====================================================================================

CREATE OR REPLACE FUNCTION app_tenant_id() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid
$$;

-- ---------- স্ট্যান্ডার্ড নীতি: tenant_id = app_tenant_id() ----------
DO $$
DECLARE
  t text;
  tenant_tables text[] := ARRAY[
    -- identity & access
    'users', 'sessions', 'otp_challenges', 'memberships', 'membership_property_scopes', 'invites',
    -- property hierarchy
    'portfolios', 'properties', 'buildings', 'floors', 'spaces', 'documents',
    -- renters & agreements
    'renters', 'renter_documents', 'agreements', 'agreement_spaces', 'charge_types',
    'agreement_charges', 'rent_escalations',
    -- billing
    'invoice_counters', 'invoices', 'invoice_lines', 'payments', 'payment_allocations',
    'deposits', 'deposit_transactions', 'late_fee_rules', 'utility_meters', 'meter_readings',
    -- ledger & expenses
    'ledger_accounts', 'journals', 'ledger_entries', 'expense_categories', 'vendors',
    'expenses', 'ownership_shares',
    -- maintenance & notices
    'maintenance_requests', 'maintenance_comments', 'maintenance_attachments',
    'notices', 'notice_recipients',
    -- system
    'notification_outbox', 'in_app_notifications', 'sms_usage', 'import_jobs',
    'idempotency_keys', 'audit_logs', 'tenant_feature_flags', 'ai_conversations', 'ai_messages'
  ];
BEGIN
  FOREACH t IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id())',
      t
    );
  END LOOP;
END $$;

-- ---------- roles: system role (tenant_id NULL) সবাই দেখে, কিন্তু বদলাতে/মুছতে পারে শুধু নিজের ----------
-- DELETE শুধু USING দেখে, তাই পড়া ও লেখার নীতি আলাদা: নইলে app system role মুছে ফেলতে পারত।
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_read ON roles;
DROP POLICY IF EXISTS tenant_insert ON roles;
DROP POLICY IF EXISTS tenant_update ON roles;
DROP POLICY IF EXISTS tenant_delete ON roles;
CREATE POLICY tenant_read ON roles FOR SELECT
  USING (tenant_id IS NULL OR tenant_id = app_tenant_id());
CREATE POLICY tenant_insert ON roles FOR INSERT
  WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY tenant_update ON roles FOR UPDATE
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY tenant_delete ON roles FOR DELETE
  USING (tenant_id = app_tenant_id());

-- ---------- role_permissions: tenant_id নেই, role এর মাধ্যমে সীমা ----------
-- দেখা: যে role দেখা যায় (system বা নিজের) তার permission।
-- বদলানো/মোছা: শুধু নিজের tenant এর custom role এর (system role এর permission শুধু seed বদলায়)।
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_read ON role_permissions;
DROP POLICY IF EXISTS tenant_insert ON role_permissions;
DROP POLICY IF EXISTS tenant_update ON role_permissions;
DROP POLICY IF EXISTS tenant_delete ON role_permissions;
CREATE POLICY tenant_read ON role_permissions FOR SELECT
  USING (EXISTS (SELECT 1 FROM roles r WHERE r.id = role_permissions.role_id));
CREATE POLICY tenant_insert ON role_permissions FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM roles r WHERE r.id = role_permissions.role_id AND r.tenant_id = app_tenant_id()));
CREATE POLICY tenant_update ON role_permissions FOR UPDATE
  USING (EXISTS (SELECT 1 FROM roles r WHERE r.id = role_permissions.role_id AND r.tenant_id = app_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM roles r WHERE r.id = role_permissions.role_id AND r.tenant_id = app_tenant_id()));
CREATE POLICY tenant_delete ON role_permissions FOR DELETE
  USING (EXISTS (SELECT 1 FROM roles r WHERE r.id = role_permissions.role_id AND r.tenant_id = app_tenant_id()));
