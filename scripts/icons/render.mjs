// Renders the recipe cards' clay icons (src/components/DishIcon.tsx), one per kind of dish, and the error notice's
// tipped-over pot (fel, src/components/ErrorNotice.tsx), with three.js in headless Chromium, and writes them to
// public/images/dishes/ as webp in three widths:
//
//   node scripts/icons/render.mjs [kind ...] [--preview <png>]
//
// Every icon is code (icons.js), lit and framed the same way (studio.js) in one material language (clay.js),
// so the set holds together and is ours to sell. With kinds, only those are rendered; --preview also writes
// every icon on its card's tone to a png, to judge the set at a glance.
import { readFile, mkdir, stat } from "node:fs/promises";
import { join, extname } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const HERE = import.meta.dirname;
const ROOT = join(HERE, "..", "..");
const OUT = join(ROOT, "public", "images", "dishes");
/** Rendered at twice the largest file: the downscale is cheap supersampling on top of MSAA. */
const RENDER = 960;
/** The share of the square the object and its shadow fill. */
const FILL = 0.95;
/** The card shows 116 px on a phone and 156 px on wider screens (WeeklyLunchboxes.module.css): 1x to 3x. */
const WIDTHS = [160, 320, 480];
const QUALITY = 82;

/** Each kind and its card's tone (TONE_BY_KIND in WeeklyLunchboxes.tsx), for the preview. */
const KINDS = {
  fisk: "oat",
  skaldjur: "peach",
  kyckling: "tomato",
  kott: "wood",
  agg: "shade",
  baljvaxter: "shade",
  pasta: "oat",
  gryta: "peach",
  sallad: "shade",
  streetfood: "peach",
  ris: "oat",
  gront: "shade",
  ovrigt: "shade",
  // Not a kind of dish: the error notice's illustration (ErrorNotice.tsx), shown on a cream card.
  fel: "shade",
};

const args = process.argv.slice(2);
const previewAt = args.indexOf("--preview");
const preview = previewAt >= 0 ? args[previewAt + 1] : null;
const wanted = args.filter((arg, i) => !arg.startsWith("--") && (previewAt < 0 || i !== previewAt + 1));
const kinds = wanted.length ? wanted : Object.keys(KINDS);
const unknown = kinds.filter((kind) => !(kind in KINDS));
if (unknown.length) {
  console.error(`Unknown kinds: ${unknown.join(", ")}. Known: ${Object.keys(KINDS).join(", ")}`);
  process.exit(1);
}
await mkdir(OUT, { recursive: true });

const TYPES = { ".js": "text/javascript", ".webp": "image/webp" };
// WebGL without a GPU: SwiftShader, as on CI runners.
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage();
page.on("pageerror", (error) => console.error("pageerror:", error.message));

await page.route("http://icons.local/**", async (route) => {
  const path = decodeURIComponent(new URL(route.request().url()).pathname);
  const file = path.startsWith("/three/")
    ? join(ROOT, "node_modules", path)
    : path.startsWith("/dishes/")
      ? join(OUT, path.slice("/dishes/".length))
      : join(HERE, path);
  try {
    await route.fulfill({ body: await readFile(file), contentType: TYPES[extname(file)] ?? "application/octet-stream" });
  } catch {
    await route.fulfill({ status: 404 });
  }
});
await page.route("http://icons.local/frame*", (route) =>
  route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><body style="margin:0;background:transparent">
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module" src="/studio.js${new URL(route.request().url()).search}"></script></body>`,
  }),
);

/** One frame of the studio with the kind's icon in it, as a png with a transparent background. */
async function frame(kind) {
  await page.goto(`http://icons.local/frame?icon=${kind}&size=${RENDER}`);
  await page.waitForFunction(() => window.__done === true, null, { timeout: 60000 });
  const url = await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"));
  return Buffer.from(url.split(",")[1], "base64");
}

/** Crops to what was drawn, shadow included, and centres it in a square with a little air around it. */
async function square(png, px) {
  const trimmed = await sharp(png).trim({ threshold: 1 }).png().toBuffer();
  const inner = Math.round(px * FILL);
  const pad = px - inner;
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  return sharp(trimmed)
    .resize(inner, inner, { fit: "contain", background: clear, kernel: "lanczos3" })
    .extend({ top: pad >> 1, bottom: pad - (pad >> 1), left: pad >> 1, right: pad - (pad >> 1), background: clear });
}

for (const kind of kinds) {
  const png = await frame(kind);
  const sizes = [];
  for (const width of WIDTHS) {
    const file = join(OUT, `${kind}-${width}.webp`);
    await (await square(png, width)).webp({ quality: QUALITY, alphaQuality: 90, effort: 6 }).toFile(file);
    sizes.push(`${width}: ${Math.round((await stat(file)).size / 1024)} kB`);
  }
  console.log(`${kind}  ${sizes.join(", ")}`);
}

if (preview) {
  const FIELD = {
    oat: "#B9A68C",
    peach: "color-mix(in srgb, #D9531E 45%, #FFF1DE)",
    tomato: "#D9531E",
    wood: "#2B1A10",
    shade: "color-mix(in srgb, #B9A68C 22%, #FFF1DE)",
  };
  const card = ([kind, tone]) => {
    const solid = tone === "wood" ? "color-mix(in srgb, #1A120B 45%, #2B1A10)" : `color-mix(in srgb, #FFF1DE 72%, ${FIELD[tone]})`;
    const fg = tone === "wood" ? "#FFF1DE" : "#1A120B";
    return `<div style="width:200px;height:300px;border-radius:32px;padding:10px;box-sizing:border-box;display:flex;
      flex-direction:column;align-items:center;color:${fg};font:600 16px/1.25 system-ui;box-shadow:0 8px 24px #0006;
      background:linear-gradient(in oklab to bottom, ${FIELD[tone]} 0%, ${FIELD[tone]} 30%, ${solid} 100%)">
      <img src="/dishes/${kind}-480.webp" style="width:156px;height:156px;margin:30px 0 auto"><div style="padding-bottom:16px">${kind}</div></div>`;
  };
  await page.route("http://icons.local/preview", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><meta charset=utf-8><body style="margin:0;padding:24px;background:#2B1A10;width:1500px">
        <div style="display:flex;flex-wrap:wrap;gap:16px">${Object.entries(KINDS).map(card).join("")}</div></body>`,
    }),
  );
  await page.setViewportSize({ width: 1548, height: 1100 });
  await page.goto("http://icons.local/preview");
  await page.waitForLoadState("networkidle");
  await page.locator("body").screenshot({ path: preview });
  console.log(`preview: ${preview}`);
}

await browser.close();
