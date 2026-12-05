import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { RecipeKind } from "@/lib/recipes/emoji";
import { DISH_ICON_WIDTHS } from "./DishIcon";

/** Every kind, checked by the compiler: a new kind in emoji.ts fails the typecheck here until it is listed. */
const EVERY_KIND: Record<RecipeKind, true> = {
  fisk: true,
  skaldjur: true,
  kyckling: true,
  kott: true,
  agg: true,
  baljvaxter: true,
  pasta: true,
  gryta: true,
  sallad: true,
  streetfood: true,
  ris: true,
  gront: true,
  ovrigt: true,
};

/** Rendered by the same script but not a kind of dish: the error notice's illustration (ErrorNotice.tsx). */
const ILLUSTRATIONS = ["fel"];

const DISHES = join(process.cwd(), "public", "images", "dishes");

describe("the clay icons", () => {
  const files = new Set(readdirSync(DISHES));
  const expected = [...Object.keys(EVERY_KIND), ...ILLUSTRATIONS].flatMap((kind) =>
    DISH_ICON_WIDTHS.map((width) => `${kind}-${width}.webp`),
  );

  it("are rendered for every kind and illustration in every width (node scripts/icons/render.mjs)", () => {
    expect(expected.filter((file) => !files.has(file))).toEqual([]);
  });

  it("leave no file behind for a kind that is gone", () => {
    expect([...files].filter((file) => !expected.includes(file))).toEqual([]);
  });
});
