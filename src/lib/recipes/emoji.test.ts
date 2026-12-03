import { describe, expect, it } from "vitest";
import { recipe } from "./fixtures";
import { DEFAULT_EMOJI, recipeEmoji } from "./emoji";

const titled = (title: string, ingredients: string[] = []) =>
  recipeEmoji(recipe({ title, matchedIngredients: ingredients, missingIngredients: [] }));

describe("recipeEmoji", () => {
  it("picks the main ingredient from the title, as part of a word", () => {
    expect(titled("Krämig laxpasta med spenat")).toBe("🐟");
    expect(titled("Kycklingwok med äggnudlar")).toBe("🍗");
    expect(titled("Räkcurry med kokos")).toBe("🦐");
  });

  it("names the protein before the kind of dish", () => {
    expect(titled("Laxsoppa med potatis")).toBe("🐟");
    expect(titled("Potatis- och purjolökssoppa")).toBe("🍲");
  });

  it("matches short words only as words", () => {
    expect(titled("Broccolipaj med riven ost")).toBe("🧀");
    expect(titled("Rostad blomkål")).toBe(DEFAULT_EMOJI);
    expect(titled("Ugnsfrittata med fetaost")).toBe("🍳");
    expect(titled("Tofuwok med jasminris")).toBe("🍚");
  });

  it("falls back on the ingredients, then on a lunchbox", () => {
    expect(titled("Veckans gryta", ["kycklingfilé", "lök"])).toBe("🍗");
    expect(titled("Mormors favorit", ["mjöl", "socker"])).toBe(DEFAULT_EMOJI);
  });
});
