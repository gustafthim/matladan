import { describe, expect, it, vi } from "vitest";
import type { OfferRow } from "@/lib/offers/types";
import type { Recipe } from "./client";
import { recipe } from "./fixtures";
import { MAX_PER_SEARCH, MAX_SEARCHED, searchRecipes } from "./search";

const pantryOf = (names: string[]) => new Map<string, OfferRow[]>(names.map((name) => [name, []]));
const names = (count: number) => Array.from({ length: count }, (_, n) => `vara${String.fromCharCode(97 + (n % 26))}${n}`);

describe("searchRecipes", () => {
  it(`searches ${MAX_PER_SEARCH} names at a time, staples first, and no more than ${MAX_SEARCHED}`, async () => {
    const fetchBatch = vi.fn<(batch: string[]) => Promise<Recipe[]>>(async () => []);
    const all = names(MAX_SEARCHED + 30);

    await searchRecipes(pantryOf(all), fetchBatch);

    expect(fetchBatch).toHaveBeenCalledTimes(MAX_SEARCHED / MAX_PER_SEARCH);
    expect(fetchBatch.mock.calls.map(([batch]) => batch)).toEqual(
      Array.from({ length: MAX_SEARCHED / MAX_PER_SEARCH }, (_, n) =>
        all.slice(n * MAX_PER_SEARCH, (n + 1) * MAX_PER_SEARCH),
      ),
    );
  });

  it("marks lines with food on offer past what was searched", async () => {
    const all = [...names(MAX_SEARCHED), "paprika"];
    const found = recipe({
      matchedIngredients: [],
      missingIngredients: ["paprika"],
      ingredients: [{ text: "1 paprika", group: null, note: null, optional: false, onSale: [] }],
    });

    const [marked] = await searchRecipes(pantryOf(all), async (batch) => (batch.includes(all[0]) ? [found] : []));

    expect(marked.ingredients[0].onSale).toEqual(["paprika"]);
    expect(marked.matchedIngredients).toEqual(["paprika"]);
  });

  it("fails when one of the searches fails", async () => {
    const fetchBatch = vi.fn(async (batch: string[]) => {
      if (batch.length < MAX_PER_SEARCH) throw new Error("kvoten slut");
      return [];
    });

    await expect(searchRecipes(pantryOf(names(MAX_PER_SEARCH + 1)), fetchBatch)).rejects.toThrow("kvoten slut");
  });
});
