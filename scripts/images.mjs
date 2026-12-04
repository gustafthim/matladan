// Writes the table photo behind every view (src/components/Table.tsx) to public/images/ as webp, from the
// licensed source photo, which is not committed (see public/images/CREDITS.md):
//
//   node scripts/images.mjs path/to/matheus-frade-KO46ZfbNdtY-unsplash.jpg
//
// The photo is taken from straight above, so it can be turned: a portrait version for phones and one turned a
// quarter for wide screens, each in four widths. A small, blurred twin of each is the inner views' surface and
// the landing's placeholder while the sharp photo loads. Every file gets the same gentle warm grade and a soft
// dark vignette; the views darken it further where text sits on it (Table.module.css).
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

/**
 * Width, webp quality and a faint blur that takes the photo's grain out: grain costs bytes and adds nothing
 * under a vignette. The wider files are seen on denser screens, where a lower quality doesn't show.
 */
const SIZES = [
  { width: 640, quality: 72, grain: 0 },
  { width: 1080, quality: 68, grain: 0 },
  { width: 1600, quality: 62, grain: 0.5 },
  { width: 2400, quality: 52, grain: 0.6 },
];
/** The blurred twin: upscaled by the browser, so a few hundred pixels are plenty. */
const BLUR = { width: 240, quality: 70, sigma: 5 };
const OUT = join(import.meta.dirname, "..", "public", "images");

const source = process.argv[2];
if (!source) {
  console.error("Usage: node scripts/images.mjs <source photo>");
  process.exit(1);
}

/** Darkens towards the edges, multiplied over the photo: white in the middle leaves it as it is. */
function vignette(width, height) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<radialGradient id="v" cx="50%" cy="50%" r="75%">` +
      `<stop offset="45%" stop-color="#fff"/><stop offset="100%" stop-color="#4a3a2e"/>` +
      `</radialGradient><rect width="100%" height="100%" fill="url(#v)"/></svg>`,
  );
}

/** Warmer and a touch darker: a little less blue, so the wood glows and cream text sits well on it. */
async function graded(input) {
  const image = sharp(input).modulate({ brightness: 0.9, saturation: 1.04 }).linear([1.02, 1, 0.93], [1, 0, -3]);
  const { info, data } = await image.raw().toBuffer({ resolveWithObject: true });
  const raw = { raw: { width: info.width, height: info.height, channels: info.channels } };
  return sharp(data, raw)
    .composite([{ input: vignette(info.width, info.height), blend: "multiply" }])
    .png({ compressionLevel: 0 })
    .toBuffer();
}

async function write(image, name, quality) {
  const file = join(OUT, `${name}.webp`);
  await image.webp({ quality, effort: 6, smartSubsample: true }).toFile(file);
  const { size } = await stat(file);
  const { width, height } = await sharp(file).metadata();
  console.log(`${name}.webp  ${width}×${height}  ${(size / 1024).toFixed(0)} kB`);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  // Honour the camera's orientation first; then the wide version is the portrait turned a quarter clockwise.
  const upright = await sharp(source).rotate().toBuffer();
  const orientations = { portrait: 0, landscape: 90 };

  for (const [orientation, angle] of Object.entries(orientations)) {
    const photo = await graded(await sharp(upright).rotate(angle).toBuffer());
    for (const { width, quality, grain } of SIZES) {
      const resized = sharp(photo).resize({ width });
      await write(grain ? resized.blur(grain) : resized, `table-${orientation}-${width}`, quality);
    }
    const blurred = sharp(photo).resize({ width: BLUR.width }).blur(BLUR.sigma);
    await write(blurred, `table-${orientation}-blur`, BLUR.quality);
  }
}

await main();
