import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The hex tokens in globals.css, read from the file, so the test checks the colours the app ships. */
const css = readFileSync(join(import.meta.dirname, "globals.css"), "utf8");
const tokens = Object.fromEntries(
  [...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map(([, name, hex]) => [name, hex]),
);

type Rgb = [number, number, number];

function rgb(token: string): Rgb {
  const hex = tokens[token];
  if (!hex) throw new Error(`No colour token --${token} in globals.css`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

/** `color-mix(in srgb, a share%, b)`: a surface of one colour over another, as glass over the wood. */
function mix(a: Rgb, share: number, b: Rgb): Rgb {
  return a.map((channel, i) => channel * share + b[i] * (1 - share)) as Rgb;
}

function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const TEXT = 4.5;
/** Large text (24px, or 19px bold) and the edges of controls such as focus rings. */
const LARGE = 3;

const cream = rgb("cream");
const ink = rgb("ink");
const inkMuted = rgb("ink-muted");
const tomato = rgb("tomato");
const oat = rgb("oat");
const wood = rgb("wood");
/** The tinted cream of emoji tiles and empty calendar cells (`--cream-shade`). */
const creamShade = mix(oat, 0.22, cream);
/** The glass where a browser draws no blur, over the darkest of the table: the worst case for its text. */
const glass = mix(cream, 0.8, wood);
/** `--ink-soft`, ink at 72% over that glass. */
const inkSoft = mix(ink, 0.72, glass);
const thickGlass = mix(cream, 0.94, wood);
/** A bright plate in the table photo, the worst case for cream type on the table. */
const plate: Rgb = [242, 234, 223];
/** The inner views' veil over that plate (Table.module.css): 50% all over, then the gradient's 54% at mid-screen
    and its 34% lower down, where the cards begin. */
const veil = rgb("veil");
const veiledMid = mix(veil, 0.54, mix(veil, 0.5, plate));
const veiledLow = mix(veil, 0.34, mix(veil, 0.5, plate));

describe("the palette's pairs pass WCAG AA", () => {
  it.each([
    ["ink on cream", ink, cream, TEXT],
    ["muted ink on cream", inkMuted, cream, TEXT],
    ["muted ink on the tinted cream (the feedback comment's placeholder, Mina fynd's up-to-date 'Visa recept')", inkMuted, creamShade, TEXT],
    ["ink on the tinted cream (the shopping list's buttons, the feedback's digits and comment)", ink, creamShade, TEXT],
    ["ink on tomato (buttons, tags, the current tab, the chosen rating)", ink, tomato, TEXT],
    ["ink on thin glass without blur", ink, glass, TEXT],
    ["soft ink (placeholders) on thin glass without blur", inkSoft, glass, TEXT],
    ["muted ink on thick glass without blur", inkMuted, thickGlass, TEXT],
    ["cream on the wood", cream, wood, TEXT],
    ["cream on a bright plate under the veil, mid-screen", cream, veiledMid, TEXT],
    ["cream on a bright plate under the veil, lower down", cream, veiledLow, TEXT],
    ["oat on the wood (muted text on the table)", oat, wood, TEXT],
    ["a tomato focus ring on cream", tomato, cream, LARGE],
    ["a tomato focus ring on the wood", tomato, wood, LARGE],
    ["a tomato check on thick glass without blur (a select's chosen row)", tomato, thickGlass, LARGE],
    ["a tomato check on the tinted cream (the chosen row under the pointer)", tomato, creamShade, LARGE],
    ["muted ink lines (button rims) on cream", inkMuted, cream, LARGE],
    ["muted ink lines (button rims) on the tinted cream", inkMuted, creamShade, LARGE],
    // The error notice (ErrorNotice.module.css) is a cream card wherever it lands, the landing's photo included.
    ["the error notice's heading and line: ink on its cream card", ink, cream, TEXT],
    ["the error notice's 'Visa tekniskt fel': muted ink on its cream card", inkMuted, cream, TEXT],
    ["the error notice's technical message: ink on the tinted cream", ink, creamShade, TEXT],
    ["the error notice's Försök igen: the tomato button's edge on its cream card", tomato, cream, LARGE],
  ])("%s", (_name, text, background, minimum) => {
    expect(contrast(text as Rgb, background as Rgb)).toBeGreaterThanOrEqual(minimum as number);
  });

  it("never puts cream text on tomato: it doesn't reach 4.5:1", () => {
    expect(contrast(cream, tomato)).toBeLessThan(TEXT);
  });
});

/**
 * The recipe cards (WeeklyLunchboxes.module.css, `.card[data-tone]`): a long title can reach up into the field,
 * so the text must read on the field, on the light tone at the bottom and on the way between them.
 */
describe("the recipe cards' text reads on every tone, from the field to the bottom", () => {
  const solid = (field: Rgb) => mix(cream, 0.72, field);
  const peach = mix(tomato, 0.45, cream);
  const tones: Array<[tone: string, text: Rgb, soft: Rgb, field: Rgb, bottom: Rgb]> = [
    ["shade", ink, ink, creamShade, solid(creamShade)],
    ["oat", ink, ink, oat, solid(oat)],
    ["peach", ink, ink, peach, solid(peach)],
    ["tomato", ink, ink, tomato, solid(tomato)],
    ["wood", cream, oat, wood, mix(ink, 0.45, wood)],
  ];

  it.each(tones)("%s", (_tone, text, soft, field, bottom) => {
    for (const background of [field, mix(field, 0.5, bottom), bottom]) {
      expect(contrast(text, background)).toBeGreaterThanOrEqual(TEXT);
      expect(contrast(soft, background)).toBeGreaterThanOrEqual(TEXT);
    }
  });
});

/**
 * "Välj", the card's primary action (`--action-*` in WeeklyLunchboxes.module.css), at the bottom of the card: from
 * the gradient's 80% stop, where its top edge sits on a short card, to the light tone at the bottom. Its label must
 * read, and its edge (the rim, or the pill itself) must stand out from the card as a control's edge does.
 */
describe("the recipe cards' Välj reads on every tone", () => {
  const solid = (field: Rgb) => mix(cream, 0.72, field);
  const peach = mix(tomato, 0.45, cream);
  /** The darker tomato rim that keeps the pill's edge on the light oat and peach bottoms. */
  const rim = mix(ink, 0.3, tomato);
  const tones: Array<[tone: string, label: Rgb, pill: Rgb, edge: Rgb, field: Rgb, bottom: Rgb]> = [
    ["shade", ink, tomato, rim, creamShade, solid(creamShade)],
    ["oat", ink, tomato, rim, oat, solid(oat)],
    ["peach", ink, tomato, rim, peach, solid(peach)],
    ["tomato", cream, ink, ink, tomato, solid(tomato)],
    ["wood", ink, tomato, tomato, wood, mix(ink, 0.45, wood)],
  ];

  it.each(tones)("%s", (_tone, label, pill, edge, field, bottom) => {
    expect(contrast(label, pill)).toBeGreaterThanOrEqual(TEXT);
    for (const background of [mix(bottom, 0.74, field), bottom]) {
      expect(contrast(edge, background)).toBeGreaterThanOrEqual(LARGE);
    }
  });
});
