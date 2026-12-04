import { describe, expect, it } from "vitest";
import type { IngredientLine } from "./client";
import { recipe } from "./fixtures";
import { byOfferShare, markOnSale, mergeRecipes } from "./onSale";

const line = (text: string, onSale: string[] = []): IngredientLine => ({
  text,
  group: null,
  note: null,
  optional: false,
  onSale,
});

describe("mergeRecipes", () => {
  it("joins what two searches found on offer in the same recipe", () => {
    const fromMeat = recipe({
      id: "gryta",
      matchedIngredients: ["falukorv"],
      missingIngredients: ["paprika", "grädde"],
      ingredients: [line("400 g falukorv", ["falukorv"]), line("1 röd paprika"), line("2 dl grädde")],
    });
    const fromVegetables = recipe({
      id: "gryta",
      matchedIngredients: ["paprika"],
      missingIngredients: ["falukorv", "grädde"],
      ingredients: [line("400 g falukorv"), line("1 röd paprika", ["paprika röd"]), line("2 dl grädde")],
    });
    const other = recipe({ id: "soppa" });

    const merged = mergeRecipes([[fromMeat, other], [fromVegetables]]);

    expect(merged.map((r) => r.id)).toEqual(["gryta", "soppa"]);
    expect(merged[0].matchedIngredients).toEqual(["falukorv", "paprika"]);
    expect(merged[0].missingIngredients).toEqual(["grädde"]);
    expect(merged[0].ingredients.map((l) => l.onSale)).toEqual([["falukorv"], ["paprika röd"], []]);
  });
});

describe("markOnSale", () => {
  const gryta = recipe({
    matchedIngredients: ["falukorv"],
    missingIngredients: ["röd paprika", "smör", "paprikapulver"],
    ingredients: [
      line("400 g falukorv", ["falukorv"]),
      line("1 röd paprika, strimlad"),
      line("1 tsk paprikapulver"),
      line("2 smörgåsar"),
    ],
  });

  it("marks a line by food on offer that it names word for word, and counts it as matched", () => {
    const marked = markOnSale(gryta, ["falukorv", "paprika röd", "smör"]);

    expect(marked.ingredients.map((l) => l.onSale)).toEqual([["falukorv"], ["paprika röd"], [], []]);
    expect(marked.matchedIngredients).toEqual(["falukorv", "röd paprika"]);
    expect(marked.missingIngredients).toEqual(["smör", "paprikapulver"]);
  });

  it("leaves the recipe as it is when nothing more is on offer", () => {
    expect(markOnSale(gryta, ["falukorv", "laxfilé"])).toBe(gryta);
  });

  it("marks mince only by mince, never by a whole cut", () => {
    const tacos = recipe({ missingIngredients: ["nötfärs"], ingredients: [line("500 g nötfärs")] });

    expect(markOnSale(tacos, ["lövbiff", "färs av nöt"])).toBe(tacos);
    expect(markOnSale(tacos, ["nötfärs"]).ingredients[0].onSale).toEqual(["nötfärs"]);
  });

  it("never marks a line by a compound with another head, either way round", () => {
    const soppa = recipe({
      missingIngredients: ["kycklingbuljong", "tomatpuré", "sötpotatis", "potatis"],
      ingredients: [
        line("1 l kycklingbuljong"),
        line("2 msk tomatpuré"),
        line("1 sötpotatis"),
        line("600 g potatis"),
      ],
    });
    const marked = (names: string[]) => markOnSale(soppa, names).ingredients.map((l) => l.onSale);

    expect(markOnSale(soppa, ["kyckling", "tomat"])).toBe(soppa);
    expect(marked(["potatis"])).toEqual([[], [], [], ["potatis"]]);
    expect(marked(["sötpotatis"])).toEqual([[], [], ["sötpotatis"], []]);
  });
});

describe("byOfferShare", () => {
  it("puts most of it on offer first and keeps the order of equals", () => {
    const half = recipe({ id: "half", matchedIngredients: ["a"], missingIngredients: ["b"] });
    const all = recipe({ id: "all", matchedIngredients: ["a"], missingIngredients: [] });
    const alsoHalf = recipe({ id: "alsoHalf", matchedIngredients: ["c"], missingIngredients: ["d"] });

    expect(byOfferShare([half, all, alsoHalf]).map((r) => r.id)).toEqual(["all", "half", "alsoHalf"]);
  });
});
