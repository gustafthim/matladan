import { describe, expect, it } from "vitest";
import type { Recipe } from "./client";
import { recipe } from "./fixtures";
import { availableSorts, sortByValue, sortRecipes } from "./sort";

const ids = (recipes: { id: string }[]) => recipes.map((r) => r.id);
const minutes = (total: number | null) => ({ prep: null, cook: null, total });
const rated = (value: number, best: number | null = 5) => ({ value, best, count: 3 });
const priced = (perServing: number) => ({ perServing, lines: [], usualLines: [] });

const boxes: Recipe[] = [
  recipe({ id: "dyr", cost: priced(52), minutes: minutes(20), rating: rated(3), matchedIngredients: ["a"] }),
  recipe({ id: "billig", cost: priced(18), minutes: minutes(45), rating: rated(9, 10), matchedIngredients: ["a", "b", "c"] }),
  recipe({ id: "okänd", minutes: minutes(null), rating: null, matchedIngredients: ["a", "b"] }),
  recipe({ id: "mellan", cost: priced(34), minutes: minutes(30), rating: rated(4.2, null), matchedIngredients: ["a"] }),
];

describe("availableSorts", () => {
  it("offers the default order and each sort the recipes differ in", () => {
    expect(availableSorts(boxes).map((sort) => sort.label)).toEqual([
      "Bäst matchning",
      "Billigast först",
      "Snabbast först",
      "Högst betyg",
      "Mest på rea",
    ]);
  });

  it("leaves out a sort that would change nothing, like price without prices", () => {
    const live = [recipe({ id: "a", minutes: minutes(20) }), recipe({ id: "b", minutes: minutes(40) })];

    expect(availableSorts(live).map((sort) => sort.id)).toEqual(["match", "quick"]);
  });
});

describe("sortRecipes", () => {
  it("keeps the order for the default sort", () => {
    expect(ids(sortRecipes(boxes, "match"))).toEqual(["dyr", "billig", "okänd", "mellan"]);
  });

  it("puts the cheapest lunchbox first and unpriced ones last", () => {
    expect(ids(sortRecipes(boxes, "cheap"))).toEqual(["billig", "mellan", "dyr", "okänd"]);
  });

  it("puts the quickest first and those without a time last", () => {
    expect(ids(sortRecipes(boxes, "quick"))).toEqual(["dyr", "mellan", "billig", "okänd"]);
  });

  it("compares ratings on their own scale, out of 5 when unsaid, unrated last", () => {
    expect(ids(sortRecipes(boxes, "rating"))).toEqual(["billig", "mellan", "dyr", "okänd"]);
  });

  it("puts most ingredients on offer first, keeping the order of ties", () => {
    expect(ids(sortRecipes(boxes, "onSale"))).toEqual(["billig", "okänd", "dyr", "mellan"]);
  });

  it("leaves the given list alone", () => {
    const copy = [...boxes];
    sortRecipes(boxes, "cheap");

    expect(boxes).toEqual(copy);
  });
});

describe("sortByValue", () => {
  it("orders by a value from outside the recipe, ties and recipes without one keeping their order", () => {
    // As "Använder rester först" does: what each recipe would use of the basket's leftovers.
    const used: Record<string, number> = { mellan: 12, okänd: 30, billig: 12 };
    expect(ids(sortByValue(boxes, (box) => used[box.id] ?? null, -1))).toEqual(["okänd", "billig", "mellan", "dyr"]);
  });
});
