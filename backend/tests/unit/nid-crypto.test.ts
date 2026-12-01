import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, describe, it } from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";

const K1 = randomBytes(32).toString("hex");
const K2 = randomBytes(32).toString("hex");
const TENANT = "0190a1b2-0000-7000-8000-000000000001";
const OTHER = "0190a1b2-0000-7000-8000-000000000002";

let c: typeof import("../../src/lib/nid-crypto.js");
let v: typeof import("../../src/modules/renters/renters.validation.js");
before(async () => {
  c = await import("../../src/lib/nid-crypto.js");
  v = await import("../../src/modules/renters/renters.validation.js");
  c.setNidKeyringForTests({ currentId: 1, keys: { 1: K1 } });
});
after(() => c.setNidKeyringForTests(null));

const codeOf = (fn: () => unknown) => {
  try {
    fn();
    return "ok";
  } catch (e) {
    return (e as { code?: string }).code;
  }
};

describe("normalizeNid", () => {
  it("accepts 10, 13 and 17 digit NIDs incl. Bangla digits and separators", () => {
    assert.equal(c.normalizeNid("১২৩৪ ৫৬৭-৮৯০"), "1234567890");
    assert.equal(c.normalizeNid("1234567890123"), "1234567890123");
    assert.equal(c.normalizeNid("12345678901234567"), "12345678901234567");
  });
  it("rejects other lengths and letters", () => {
    for (const bad of ["123456789", "12345678901", "12345678901234", "12345abcde"]) assert.equal(c.normalizeNid(bad), null);
  });
});

describe("NID encryption", () => {
  it("round-trips and never contains the plaintext", () => {
    const blob = c.encryptNid("1234567890", TENANT);
    assert.equal(c.decryptNid(blob, TENANT), "1234567890");
    assert.equal(blob.includes(Buffer.from("1234567890")), false);
    assert.equal(blob[0], 1, "format version");
    assert.equal(blob[1], 1, "key id");
  });
  it("uses a fresh IV every time", () => {
    assert.notDeepEqual(c.encryptNid("1234567890", TENANT), c.encryptNid("1234567890", TENANT));
  });
  it("cannot be decrypted under another tenant (AAD)", () => {
    const blob = c.encryptNid("1234567890", TENANT);
    assert.equal(codeOf(() => c.decryptNid(blob, OTHER)), "ERR_NID_CORRUPT");
  });
  it("detects tampering", () => {
    const blob = c.encryptNid("1234567890", TENANT);
    blob[blob.length - 1] ^= 1;
    assert.equal(codeOf(() => c.decryptNid(blob, TENANT)), "ERR_NID_CORRUPT");
  });
  it("supports key rotation: old ciphertext still readable, new writes use the new key", () => {
    const old = c.encryptNid("1234567890123", TENANT);
    c.setNidKeyringForTests({ currentId: 2, keys: { 1: K1, 2: K2 } });
    assert.equal(c.decryptNid(old, TENANT), "1234567890123");
    assert.equal(c.nidKeyId(old), 1);
    assert.equal(c.nidKeyId(c.encryptNid("1234567890123", TENANT)), 2);
    c.setNidKeyringForTests({ currentId: 2, keys: { 2: K2 } }); // পুরনো key সরালে
    assert.equal(codeOf(() => c.decryptNid(old, TENANT)), "ERR_NID_KEY_MISSING");
    c.setNidKeyringForTests({ currentId: 1, keys: { 1: K1 } });
  });
  it("refuses to store NIDs when no key is configured", () => {
    c.setNidKeyringForTests({ currentId: 1, keys: {} });
    assert.equal(codeOf(() => c.encryptNid("1234567890", TENANT)), "ERR_NID_ENCRYPTION_UNAVAILABLE");
    c.setNidKeyringForTests({ currentId: 1, keys: { 1: K1 } });
  });
});

describe("normalizePhone", () => {
  it("normalises Bangladeshi mobiles to E.164", () => {
    for (const raw of ["01712345678", "8801712345678", "+880 1712-345678", "০১৭১২৩৪৫৬৭৮"]) {
      assert.equal(v.normalizePhone(raw), "+8801712345678", raw);
    }
  });
  it("keeps foreign E.164 numbers and rejects junk", () => {
    assert.equal(v.normalizePhone("+447911123456"), "+447911123456");
    for (const bad of ["01212345678", "1712345678", "+880123", "abc"]) assert.equal(v.normalizePhone(bad), null, bad);
  });
});
