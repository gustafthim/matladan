import { describe, expect, it } from "vitest";
import { recipe } from "./fixtures";
import {
  availableFilters,
  filterRecipes,
  groupFilters,
  ITEM_LIMIT_ID,
  itemLimitFilter,
  MAX_ITEMS,
  offersItemLimit,
} from "./filter";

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
const salad = recipe({
  id: "salad",
  title: "Laxsallad",
  categories: ["Lunch"],
  diets: ["pescatarian"],
  missingIngredients: ["a", "b", "c", "d", "e", "f", "g"],
});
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
    const boxes = [
      recipe({ categories: ["matlada", "kvalls-mat"] }),
      recipe({ categories: ["matlada", "kvalls-mat"] }),
      recipe({ categories: [] }),
    ];

    expect(availableFilters(boxes).map((filter) => filter.label)).toEqual(["Matlåda", "Kvalls mat"]);
  });

  it("shows a category named like a diet only once", () => {
    const boxes = [
      recipe({ categories: ["vegetariskt"], diets: ["vegetarian"] }),
      recipe({ categories: ["vegetariskt"] }),
      recipe({}),
    ];

    expect(availableFilters(boxes).filter((filter) => filter.label === "Vegetariskt")).toHaveLength(1);
  });

  it("leaves out a filter every recipe passes, since it narrows nothing", () => {
    expect(availableFilters([wok, soup]).map((filter) => filter.label)).not.toContain("Middag");
  });

  it("offers nothing for no recipes", () => {
    expect(availableFilters([])).toEqual([]);
  });
});

describe("groupFilters", () => {
  it("sorts the filters into the menu's sections, leaving out empty ones", () => {
    const groups = groupFilters(availableFilters(all)).map(({ group, filters }) => [group, filters.map((f) => f.label)]);

    expect(groups).toEqual([
      ["diet", ["Vegetariskt", "Veganskt", "Pescetariskt"]],
      ["effort", ["Högst 30 min"]],
      ["category", ["Middag"]],
    ]);
  });

  it("keeps a section asked for even when it has no chips, in its place", () => {
    const groups = groupFilters(availableFilters([wok, soup]), ["effort"]).map(({ group }) => group);

    expect(groups).toEqual(["diet", "effort"]);
  });
});

describe("item limit", () => {
  it("is offered only when the recipes need different numbers of items to buy", () => {
    expect(offersItemLimit(all)).toBe(true);
    expect(offersItemLimit([wok, soup])).toBe(false);
    expect(offersItemLimit([])).toBe(false);
  });

  it("keeps the recipes with at most that many items to buy", () => {
    const limit = itemLimitFilter(6)!;

    expect(limit.id).toBe(ITEM_LIMIT_ID);
    expect(limit.group).toBe("effort");
    expect(limit.label).toBe("Högst 6 varor att köpa");
    expect(ids(filterRecipes(all, "", [limit]))).toEqual(["wok", "soup"]);
    expect(ids(filterRecipes(all, "", [itemLimitFilter(7)!]))).toEqual(["wok", "soup", "salad"]);
  });

  it("counts a single item in the singular", () => {
    const one = recipe({ id: "one", missingIngredients: ["lök"] });
    const two = recipe({ id: "two", missingIngredients: ["lök", "vitlök"] });

    expect(itemLimitFilter(1)!.label).toBe("Högst 1 vara att köpa");
    expect(ids(filterRecipes([one, two], "", [itemLimitFilter(1)!]))).toEqual(["one"]);
  });

  it("means no limit at the slider's top, so every recipe stays", () => {
    expect(itemLimitFilter(MAX_ITEMS)).toBeNull();
    expect(itemLimitFilter(MAX_ITEMS - 1)!.label).toBe(`Högst ${MAX_ITEMS - 1} varor att köpa`);
  });

  it("combines with the other filters", () => {
    expect(ids(filterRecipes(all, "", [itemLimitFilter(6)!, byLabel("Veganskt")]))).toEqual(["soup"]);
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

describe("prices", () => {
  const priced = (id: string, perServing: number) => recipe({ id, cost: { perServing, lines: [], usualLines: [] } });
  const boxes = [priced("dyr", 52), priced("billig", 18), recipe({ id: "okänd" }), priced("mellan", 34)];

  it("offers the price limits some recipe is under, in the price section", () => {
    const prices = availableFilters(boxes).filter((filter) => filter.group === "price");

    expect(prices.map((filter) => filter.label)).toEqual(["Högst 30 kr/matlåda", "Högst 40 kr/matlåda"]);
    expect(ids(filterRecipes(boxes, "", availableFilters(boxes).filter((f) => f.label === "Högst 40 kr/matlåda")))).toEqual([
      "billig",
      "mellan",
    ]);
  });

  it("offers no price limits without prices", () => {
    expect(availableFilters(all).some((filter) => filter.id.startsWith("price:"))).toBe(false);
  });
});
