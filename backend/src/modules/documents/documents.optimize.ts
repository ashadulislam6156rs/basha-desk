import sharp from "sharp";

/** ছবির সর্বোচ্চ দৈর্ঘ্য/প্রস্থ (px)। NID পড়ার জন্য যথেষ্ট, অথচ ফোনের 12MP ছবির চেয়ে অনেক ছোট। */
export const IMAGE_MAX_DIMENSION = 2000;
const IMAGE_QUALITY = 80;
// decompression-bomb রোধ: ৫০ মেগাপিক্সেলের বেশি ছবি প্রত্যাখ্যান
const MAX_PIXELS = 50_000_000;

export type OptimizeResult = { body: Buffer; optimized: boolean };

/**
 * ছবি অপ্টিমাইজ: EXIF অনুযায়ী ঘোরানো, GPS/EXIF metadata মোছা (privacy), বড় ছবি ছোট করা, নতুন করে compress।
 * ফরম্যাট (mime) একই থাকে। ফল বড় হলে আসলটাই রাখা হয়। PDF ও অন্য ফাইল অপরিবর্তিত।
 * ছবি পড়া না গেলে (নষ্ট ফাইল) throw করে — caller 422 দেয়।
 */
export async function optimizeFile(mime: string, input: Buffer): Promise<OptimizeResult> {
  if (mime !== "image/jpeg" && mime !== "image/png" && mime !== "image/webp") return { body: input, optimized: false };
  let pipeline = sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "error" })
    .rotate()
    .resize({ width: IMAGE_MAX_DIMENSION, height: IMAGE_MAX_DIMENSION, fit: "inside", withoutEnlargement: true });
  if (mime === "image/jpeg") pipeline = pipeline.jpeg({ quality: IMAGE_QUALITY, mozjpeg: true });
  else if (mime === "image/webp") pipeline = pipeline.webp({ quality: IMAGE_QUALITY });
  else pipeline = pipeline.png({ compressionLevel: 9, effort: 7 });
  const output = await pipeline.toBuffer();
  return output.byteLength < input.byteLength ? { body: output, optimized: true } : { body: input, optimized: false };
}

/** প্রোফাইল ছবি: মাঝখান থেকে বর্গ করে কেটে 512×512 WebP; EXIF মোছা। নষ্ট ছবিতে throw করে। */
export async function optimizeAvatar(input: Buffer): Promise<Buffer> {
  return sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "error" })
    .rotate()
    .resize(512, 512, { fit: "cover", position: "attention" })
    .webp({ quality: 82 })
    .toBuffer();
}
