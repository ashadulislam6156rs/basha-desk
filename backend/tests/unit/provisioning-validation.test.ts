import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

// provisioning.service env লোড করে; DB তে কোনো কোয়েরি হয় না, শুধু ভ্যালিডেশন টেস্ট
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";

let mod: typeof import("../../src/modules/platform-tenants/provisioning.service.js");
before(async () => {
  mod = await import("../../src/modules/platform-tenants/provisioning.service.js");
});

describe("SlugSchema", () => {
  const cases: [string, boolean][] = [
    ["ab", false],
    ["abc", true],
    ["Rahman-Villa", true],
    ["-bad", false],
    ["bad-", false],
    ["rahman_villa", false],
    ["a".repeat(30), true],
    ["a".repeat(31), false],
  ];
  for (const [slug, ok] of cases) {
    it(`${JSON.stringify(slug)} → ${ok ? "valid" : "invalid"}`, () => {
      assert.equal(mod.SlugSchema.safeParse(slug).success, ok);
    });
  }
  it("lower-cases the slug", () => {
    assert.equal(mod.SlugSchema.parse("Rahman-Villa"), "rahman-villa");
  });
});

describe("ProvisionTenantSchema", () => {
  const base = { name: "Rahman Villa", slug: "rahman", planCode: "pro", owner: { name: "Mr Rahman", phone: "+880 1712-345678" } };

  it("accepts an owner without a password (setup-link flow) and normalises fields", () => {
    const parsed = mod.ProvisionTenantSchema.parse(base);
    assert.equal(parsed.planCode, "PRO");
    assert.equal(parsed.owner.phone, "+8801712345678");
    assert.equal(parsed.owner.password, undefined);
  });
  it("requires an email or phone for the owner", () => {
    assert.equal(mod.ProvisionTenantSchema.safeParse({ ...base, owner: { name: "Mr Rahman" } }).success, false);
  });
  it("rejects passwords over bcrypt's 72-byte limit", () => {
    const owner = { ...base.owner, password: "অ".repeat(30) }; // 30 × 3 bytes = 90 bytes
    assert.equal(mod.ProvisionTenantSchema.safeParse({ ...base, owner }).success, false);
  });
});

describe("trialEndFrom", () => {
  it("defaults to one year after creation", () => {
    assert.equal(mod.trialEndFrom(new Date("2026-12-01T10:00:00Z")).toISOString(), "2027-12-01T10:00:00.000Z");
  });
});
