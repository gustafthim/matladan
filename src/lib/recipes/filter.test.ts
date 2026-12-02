import { describe, expect, it } from "vitest";
import { recipe } from "./fixtures";
import { availableFilters, filterRecipes } from "./filter";

const wok = recipe({
  id: "wok",
  title: "Kycklingwok med nudlar",
  categories: ["Middag", "Asiatiskt"],
  minutes: { prep: null, cook: null, total: 25 },
  matchedIngredients: ["kycklingbröst"],
  ingredients: [{ text: "2 msk soja", group: null, note: null, optional: false, onSale: [] }],
});
const soup = recipe({
  id: "soup",
  title: "Linssoppa",
  categories: ["middag", "Soppa"],
  diets: ["vegetarian", "vegan"],
  minutes: { prep: null, cook: null, total: 45 },
  matchedIngredients: ["röda linser"],
});
const salad = recipe({ id: "salad", title: "Laxsallad", categories: ["Lunch"], diets: ["pescatarian"] });
const all = [wok, soup, salad];

const ids = (recipes: { id: string }[]) => recipes.map((r) => r.id);
const byLabel = (label: string) => availableFilters(all).find((filter) => filter.label === label)!;

describe("availableFilters", () => {
  it("offers diets, a time limit and shared categories that some recipe passes", () => {
    expect(availableFilters(all).map((filter) => filter.label)).toEqual([
      "Vegetariskt",
      "Veganskt",
      "Pescetariskt",
      "Högst 30 min",
      "Middag",
    ]);
  });

  it("names Tiny Plates' category slugs in Swedish", () => {
    const boxes = [recipe({ categories: ["matlada", "kvalls-mat"] }), recipe({ categories: ["matlada", "kvalls-mat"] })];

    expect(availableFilters(boxes).map((filter) => filter.label)).toEqual(["Matlåda", "Kvalls mat"]);
  });

  it("offers nothing for no recipes", () => {
    expect(availableFilters([])).toEqual([]);
  });
});

describe("filterRecipes", () => {
  it("keeps everything, in order, without search or filters", () => {
    expect(ids(filterRecipes(all, "  ", []))).toEqual(["wok", "soup", "salad"]);
  });

  it("finds every word of the search in title, ingredients or categories, in any case", () => {
    expect(ids(filterRecipes(all, "KYCKLING soja", []))).toEqual(["wok"]);
    expect(ids(filterRecipes(all, "linser", []))).toEqual(["soup"]);
    expect(ids(filterRecipes(all, "middag", []))).toEqual(["wok", "soup"]);
    expect(ids(filterRecipes(all, "pizza", []))).toEqual([]);
  });

  it("needs every chosen filter", () => {
    expect(ids(filterRecipes(all, "", [byLabel("Middag")]))).toEqual(["wok", "soup"]);
    expect(ids(filterRecipes(all, "", [byLabel("Middag"), byLabel("Högst 30 min")]))).toEqual(["wok"]);
    expect(ids(filterRecipes(all, "", [byLabel("Veganskt")]))).toEqual(["soup"]);
  });
});
