import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { optimizeFile } from "../../src/modules/documents/documents.optimize.js";

test("large JPEG is downscaled to 2000px and shrinks", async () => {
  const raw = Buffer.alloc(4000 * 3000 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 7 + (i >> 9)) & 255;
  const input = await sharp(raw, { raw: { width: 4000, height: 3000, channels: 3 } }).jpeg({ quality: 100 }).toBuffer();
  const out = await optimizeFile("image/jpeg", input);
  assert.equal(out.optimized, true);
  assert.ok(out.body.byteLength < input.byteLength);
  const meta = await sharp(out.body).metadata();
  assert.equal(meta.format, "jpeg");
  assert.equal(Math.max(meta.width ?? 0, meta.height ?? 0), 2000);
});

test("PDF passes through untouched", async () => {
  const pdf = Buffer.from("%PDF-1.4 test");
  const out = await optimizeFile("application/pdf", pdf);
  assert.equal(out.optimized, false);
  assert.equal(out.body, pdf);
});

test("corrupt image throws", async () => {
  const bad = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(50, 1)]);
  await assert.rejects(optimizeFile("image/jpeg", bad));
});
