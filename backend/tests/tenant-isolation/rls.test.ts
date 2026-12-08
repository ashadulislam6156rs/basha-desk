// Tenant isolation (RLS) স্যুট — Plan P1-15
// আসল DB তে app role (DATABASE_URL → basha_app) দিয়ে চলে। প্রতিটি কেস একটা transaction এ
// ডাটা বানায় ও শেষে ইচ্ছাকৃত rollback করে, তাই DB তে কিছু থেকে যায় না।
//   npm run test:tenant-isolation
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { asTenant, inRollback, prisma, suffix, type Tx } from "../helpers/db.js";

// RLS ছাড়া থাকার অনুমতি আছে এমন tenant_id-যুক্ত control-plane টেবিল (05_Schema §1)
const CONTROL_PLANE = new Set([
  "tenant_domains",
  "subscriptions",
  "platform_invoices",
  "platform_payments",
  "support_access_grants",
  "platform_audit_logs",
  "tenant_usage_counters",
  "offer_redemptions",
]);

/** দুই tenant, প্রত্যেকের একটা user ও property। */
async function seedTwoTenants(tx: Tx) {
  const s = suffix();
  const [a, b] = await Promise.all([
    tx.tenant.create({ data: { slug: `rls-a-${s}`, name: "RLS A", status: "READY" } }),
    tx.tenant.create({ data: { slug: `rls-b-${s}`, name: "RLS B", status: "READY" } }),
  ]);
  await asTenant(tx, a.id);
  const userA = await tx.user.create({ data: { tenantId: a.id, kind: "STAFF", name: "User A", email: `a-${s}@rls.test` } });
  const propA = await tx.property.create({ data: { tenantId: a.id, name: "Prop A", address: "Dhaka" } });
  await asTenant(tx, b.id);
  const userB = await tx.user.create({ data: { tenantId: b.id, kind: "STAFF", name: "User B", email: `b-${s}@rls.test` } });
  const propB = await tx.property.create({ data: { tenantId: b.id, name: "Prop B", address: "Ctg" } });
  return { a, b, userA, userB, propA, propB };
}

after(async () => {
  await prisma.$disconnect();
});

describe("RLS configuration", () => {
  it("app connects as a role that cannot bypass RLS", async () => {
    const [role] = await prisma.$queryRaw<{ name: string; super: boolean; bypass: boolean }[]>`
      SELECT current_user::text AS name, rolsuper AS super, rolbypassrls AS bypass
      FROM pg_roles WHERE rolname = current_user`;
    assert.equal(role.super, false, `${role.name} is a superuser`);
    assert.equal(role.bypass, false, `${role.name} has BYPASSRLS`);
    const [owned] = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user`;
    assert.equal(owned.n, 0, `${role.name} owns tables; use a separate migration role`);
  });

  it("every tenant-scoped table has ENABLE + FORCE RLS with a policy", async () => {
    const rows = await prisma.$queryRaw<{ t: string; rls: boolean; force: boolean; policies: number }[]>`
      SELECT c.relname::text AS t, c.relrowsecurity AS rls, c.relforcerowsecurity AS force,
             (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
        AND (c.relname = 'role_permissions' OR EXISTS (
          SELECT 1 FROM information_schema.columns k
          WHERE k.table_schema = 'public' AND k.table_name = c.relname AND k.column_name = 'tenant_id'))`;
    const missing = rows
      .filter((r) => !CONTROL_PLANE.has(r.t))
      .filter((r) => !r.rls || !r.force || r.policies === 0)
      .map((r) => r.t);
    assert.deepEqual(missing, [], `tables without RLS: ${missing.join(", ")} — add them to a migration`);
    assert.ok(rows.length > 50, "expected the full tenant table set");
  });
});

describe("RLS behaviour", () => {
  it("a tenant sees only its own rows", async () => {
    const seen = await inRollback(async (tx) => {
      const { a, b, userB, propB } = await seedTwoTenants(tx);
      await asTenant(tx, b.id);
      return {
        users: (await tx.user.findMany({ where: { email: { endsWith: "@rls.test" } } })).map((u) => u.id),
        props: (await tx.property.findMany({ where: { tenantId: { in: [a.id, b.id] } } })).map((p) => p.id),
        explicitA: await tx.user.count({ where: { tenantId: a.id } }),
        expected: { user: userB.id, prop: propB.id },
      };
    });
    assert.deepEqual(seen.users, [seen.expected.user]);
    assert.deepEqual(seen.props, [seen.expected.prop]);
    assert.equal(seen.explicitA, 0, "filtering by another tenant's id must still return nothing");
  });

  it("no tenant context → no rows (fail-closed)", async () => {
    const counts = await inRollback(async (tx) => {
      await seedTwoTenants(tx);
      await asTenant(tx, null);
      return { users: await tx.user.count(), props: await tx.property.count() };
    });
    assert.deepEqual(counts, { users: 0, props: 0 });
  });

  it("cannot update or delete another tenant's rows", async () => {
    const result = await inRollback(async (tx) => {
      const { b, userA, propA } = await seedTwoTenants(tx);
      await asTenant(tx, b.id);
      const updated = await tx.user.updateMany({ where: { id: userA.id }, data: { name: "hacked" } });
      const deleted = await tx.property.deleteMany({ where: { id: propA.id } });
      return { updated: updated.count, deleted: deleted.count };
    });
    assert.deepEqual(result, { updated: 0, deleted: 0 });
  });

  it("cannot insert a row for another tenant", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const { a, b } = await seedTwoTenants(tx);
        await asTenant(tx, b.id);
        await tx.property.create({ data: { tenantId: a.id, name: "Injected", address: "x" } });
      }),
      /row-level security|42501/i,
    );
  });

  it("cannot move a row to another tenant", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const { a, b, propB } = await seedTwoTenants(tx);
        await asTenant(tx, b.id);
        await tx.property.update({ where: { id: propB.id }, data: { tenantId: a.id } });
      }),
      /row-level security|42501/i,
    );
  });

  it("system roles are readable by every tenant but not deletable or editable", async () => {
    const result = await inRollback(async (tx) => {
      const { b } = await seedTwoTenants(tx);
      await asTenant(tx, b.id);
      const systemRoles = await tx.role.findMany({ where: { tenantId: null, isSystem: true }, select: { id: true } });
      const ids = systemRoles.map((r) => r.id);
      const updated = await tx.role.updateMany({ where: { id: { in: ids } }, data: { nameEn: "hacked" } });
      const permsDeleted = await tx.rolePermission.deleteMany({ where: { roleId: { in: ids } } });
      const deleted = await tx.role.deleteMany({ where: { id: { in: ids } } });
      return { visible: ids.length, updated: updated.count, permsDeleted: permsDeleted.count, deleted: deleted.count };
    });
    assert.ok(result.visible > 0, "seeded system roles must be visible (run npm run db:seed)");
    assert.deepEqual({ ...result, visible: undefined }, { visible: undefined, updated: 0, permsDeleted: 0, deleted: 0 });
  });

  it("provisioning steps work under RLS (defaults, owner, setup invite)", async () => {
    const { seedTenantDefaults, assignOwner } = await import("../../src/modules/platform-tenants/tenant-defaults.js");
    const { createOwnerSetupInvite } = await import("../../src/modules/platform-tenants/provisioning.service.js");
    const result = await inRollback(async (tx) => {
      const tenant = await tx.tenant.create({ data: { slug: `rls-p-${suffix()}`, name: "Prov", status: "PROVISIONING" } });
      await asTenant(tx, tenant.id);
      await seedTenantDefaults(tx, tenant.id);
      const owner = await tx.user.create({ data: { tenantId: tenant.id, kind: "STAFF", name: "Owner", email: `o-${suffix()}@rls.test` } });
      await assignOwner(tx, tenant.id, owner.id);
      const setup = await createOwnerSetupInvite(tx, tenant.id, "prov.test", owner);
      return {
        chargeTypes: await tx.chargeType.count(),
        ledgerAccounts: await tx.ledgerAccount.count(),
        ownerMembership: await tx.membership.count({ where: { userId: owner.id, role: { code: "OWNER" } } }),
        invites: await tx.invite.count({ where: { invitedById: owner.id, status: "PENDING" } }),
        setupUrl: setup.setupUrl,
      };
    });
    assert.ok(result.chargeTypes > 0 && result.ledgerAccounts > 0, "tenant defaults were not created");
    assert.equal(result.ownerMembership, 1);
    assert.equal(result.invites, 1);
    assert.match(result.setupUrl, /^https?:\/\/prov\.test\/api\/v1\/access\/invites\/accept#.{40,}$/);
  });

  it("a tenant's custom role is invisible to other tenants", async () => {
    const seen = await inRollback(async (tx) => {
      const { a, b } = await seedTwoTenants(tx);
      await asTenant(tx, a.id);
      const custom = await tx.role.create({ data: { tenantId: a.id, code: "RLS_CUSTOM", nameBn: "x", nameEn: "x" } });
      await asTenant(tx, b.id);
      return tx.role.count({ where: { id: custom.id } });
    });
    assert.equal(seen, 0);
  });
});
