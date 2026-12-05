import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { DemoData } from "@/lib/demo/data";
import { demoWeek } from "@/lib/demo/week";
import type { IngredientLine, Recipe } from "@/lib/recipes/client";
import { recipe } from "@/lib/recipes/fixtures";
import { byOwnItems, demoOwnRecipes, matchingRecipes, ownQuery, ownRecipe, ownRecipes, searchOwnRecipes } from "./search";

const line = (text: string, onSale: string[] = []): IngredientLine => ({
  text,
  group: null,
  note: null,
  optional: false,
  onSale,
});

describe("ownQuery", () => {
  it("sends the visitor's items first, as the Worker reads them, then the offers in the pantry's order", () => {
    expect(ownQuery(["Kycklingfilé", "Crème fraiche 34 %"], ["laxfilé", "broccoli"])).toEqual([
      "kycklingfilé",
      "crème fraiche",
      "laxfilé",
      "broccoli",
    ]);
  });

  it("sends a name once, when an item is on offer too", () => {
    expect(ownQuery(["Paprika", "paprika"], ["broccoli", "paprika"])).toEqual(["paprika", "broccoli"]);
  });

  it("keeps within one search, the visitor's items before the offers", () => {
    const offers = Array.from({ length: 30 }, (_, i) => `erbjudande ${String.fromCharCode(97 + i)}`);
    const query = ownQuery(["kycklingfilé", "paprika", "lök"], offers);

    expect(query).toHaveLength(20);
    expect(query.slice(0, 3)).toEqual(["kycklingfilé", "paprika", "lök"]);
    expect(query.slice(3)).toEqual(offers.slice(0, 17));
  });

  it("sends only the items without offers", () => {
    expect(ownQuery(["paprika"], [])).toEqual(["paprika"]);
  });
});

describe("ownRecipe", () => {
  const pie = recipe({
    id: "paj",
    title: "Paprikapaj med kyckling",
    matchedIngredients: ["kycklingfilé", "röd paprika", "crème fraiche"],
    missingIngredients: ["ägg"],
    ingredients: [
      line("400 g kycklingfilé", ["kycklingfilé"]),
      line("1 röd paprika", ["paprika", "paprika röd"]),
      line("2 dl crème fraiche", ["crème fraiche"]),
      line("3 ägg"),
    ],
  });

  it("names the visitor's items the recipe uses, as typed and in their order", () => {
    const own = ownRecipe(pie, ["Paprika", "Kycklingfilé", "lök"], ["paprika röd", "crème fraiche"]);

    expect(own.ownItems).toEqual(["Paprika", "Kycklingfilé"]);
  });

  // An own item is no offer: the drawer's "Rea", the card's "N på rea" and Handla's prices read these.
  it("keeps only the offers on the lines and among what is on offer", () => {
    const own = ownRecipe(pie, ["Paprika", "Kycklingfilé"], ["paprika röd", "crème fraiche"]);

    expect(own.ingredients.map(({ onSale }) => onSale)).toEqual([[], ["paprika röd"], ["crème fraiche"], []]);
    expect(own.matchedIngredients).toEqual(["röd paprika", "crème fraiche"]);
  });

  // The item limit's filter counts what is left to buy.
  it("counts what only the visitor's items cover as at home, not to buy", () => {
    const own = ownRecipe(pie, ["Kycklingfilé"], ["paprika röd", "crème fraiche"]);

    expect(own.matchedIngredients).not.toContain("kycklingfilé");
    expect(own.missingIngredients).toEqual(["ägg"]);
  });

  it("counts an item word for word in a line the search didn't answer for as at home too", () => {
    const own = ownRecipe(pie, ["ägg"], ["paprika röd", "crème fraiche"]);

    expect(own.ownItems).toEqual(["ägg"]);
    expect(own.missingIngredients).toEqual([]);
  });

  it("keeps an item that is on offer too as both", () => {
    const own = ownRecipe(pie, ["crème fraiche"], ["crème fraiche"]);

    expect(own.ownItems).toEqual(["crème fraiche"]);
    expect(own.ingredients[2].onSale).toEqual(["crème fraiche"]);
    expect(own.matchedIngredients).toContain("crème fraiche");
  });

  // Without "Ta med veckans erbjudanden" the search sends the items alone, and still the lines on offer are marked.
  it("marks a line on offer that the search didn't send, word for word", () => {
    const answered = recipe({
      matchedIngredients: ["kycklingfilé"],
      missingIngredients: ["broccoli", "paprikapulver"],
      ingredients: [line("400 g kycklingfilé", ["kycklingfilé"]), line("1 broccoli"), line("1 tsk paprikapulver")],
    });

    const own = ownRecipe(answered, ["kycklingfilé"], ["broccoli", "paprika"]);

    expect(own.ingredients.map(({ onSale }) => onSale)).toEqual([[], ["broccoli"], []]);
    expect(own.matchedIngredients).toEqual(["broccoli"]);
    expect(own.missingIngredients).toEqual(["paprikapulver"]);
  });

  it("leaves nothing on offer without offers", () => {
    const own = ownRecipe(pie, ["paprika"], []);

    expect(own.ingredients.every(({ onSale }) => onSale.length === 0)).toBe(true);
    expect(own.ownItems).toEqual(["paprika"]);
  });
});

describe("ownRecipes", () => {
  const soup = recipe({
    id: "soppa",
    title: "Kycklingsoppa",
    matchedIngredients: [],
    missingIngredients: ["kycklingbuljong", "paprikapulver", "potatis"],
    ingredients: [line("2 tärningar kycklingbuljong"), line("1 tsk paprikapulver"), line("4 potatisar")],
  });
  const wok = recipe({
    id: "wok",
    title: "Kycklingwok",
    matchedIngredients: ["broccoli"],
    missingIngredients: ["kycklingfilé", "röd paprika"],
    ingredients: [line("400 g kycklingfilé"), line("1 röd paprika"), line("1 broccoli", ["broccoli"])],
  });
  const salad = recipe({
    id: "sallad",
    title: "Broccolisallad",
    matchedIngredients: ["broccoli"],
    missingIngredients: [],
    ingredients: [line("1 broccoli", ["broccoli"])],
  });
  const stew = recipe({
    id: "gryta",
    title: "Kycklinggryta",
    matchedIngredients: ["broccoli"],
    missingIngredients: ["kycklingfilé"],
    ingredients: [line("400 g kycklingfilé"), line("1 broccoli", ["broccoli"])],
  });

  it("marks every line that names an item word for word, also one an offer covers", () => {
    const covered = recipe({
      matchedIngredients: ["röd paprika"],
      ingredients: [line("1 röd paprika", ["paprika röd"])],
    });
    const [found] = ownRecipes([covered], ["paprika"], ["paprika röd"]);

    expect(found.ownItems).toEqual(["paprika"]);
    expect(found.ingredients[0].onSale).toEqual(["paprika röd"]);
  });

  // The same product, never shared letters: "kyckling" is no kycklingbuljong, "paprika" no paprikapulver.
  it("never marks a compound with another head by an item", () => {
    expect(ownRecipes([soup], ["kyckling", "paprika", "potatis"], [])).toEqual([]);
  });

  it("keeps only the recipes that use an item, most of the items first", () => {
    const found = ownRecipes([salad, stew, soup, wok], ["kycklingfilé", "paprika"], ["broccoli"]);

    expect(found.map(({ id }) => id)).toEqual(["wok", "gryta"]);
    expect(found[0].ownItems).toEqual(["kycklingfilé", "paprika"]);
    expect(found[1].ownItems).toEqual(["kycklingfilé"]);
  });
});

describe("matchingRecipes", () => {
  const both = recipe({ id: "båda", ownItems: ["lök", "paprika"] });
  const one = recipe({ id: "en", ownItems: ["paprika"] });

  it("keeps every recipe for any of the items", () => {
    expect(matchingRecipes([both, one], "any", 2)).toEqual([both, one]);
  });

  it("keeps the recipes that use every item for all of them", () => {
    expect(matchingRecipes([both, one], "all", 2)).toEqual([both]);
    expect(matchingRecipes([both, one], "all", 1)).toEqual([both, one]);
  });
});

describe("byOwnItems", () => {
  const withItems = (id: string, ownItems: string[], matched: number, missing: number): Recipe =>
    recipe({
      id,
      ownItems,
      matchedIngredients: Array.from({ length: matched }, (_, i) => `rea ${i}`),
      missingIngredients: Array.from({ length: missing }, (_, i) => `full ${i}`),
    });

  it("sorts by how many items a recipe uses, then most of it on offer, as Veckans matlådor", () => {
    const sorted = byOwnItems([
      withItems("ett-lite-rea", ["lök"], 1, 3),
      withItems("inget", [], 3, 0),
      withItems("två", ["lök", "paprika"], 0, 4),
      withItems("ett-mycket-rea", ["paprika"], 3, 1),
    ]);

    expect(sorted.map(({ id }) => id)).toEqual(["två", "ett-mycket-rea", "ett-lite-rea", "inget"]);
  });
});

describe("searchOwnRecipes", () => {
  const found = recipe({
    id: "wok",
    matchedIngredients: ["kycklingfilé", "broccoli"],
    ingredients: [line("400 g kycklingfilé", ["kycklingfilé"]), line("1 broccoli", ["broccoli"])],
  });
  const pantry = new Map([
    ["broccoli", []],
    ["laxfilé", []],
  ]);

  it("asks once, for the items and the week's offers, and tells them apart in what comes back", async () => {
    const fetchBatch = vi.fn().mockResolvedValue([found]);

    const [wok] = await searchOwnRecipes(["Kycklingfilé"], pantry, true, fetchBatch);

    expect(fetchBatch).toHaveBeenCalledTimes(1);
    expect(fetchBatch).toHaveBeenCalledWith(["kycklingfilé", "broccoli", "laxfilé"]);
    expect(wok.ownItems).toEqual(["Kycklingfilé"]);
    expect(wok.ingredients.map(({ onSale }) => onSale)).toEqual([[], ["broccoli"]]);
  });

  it("asks for the items alone without the offers, and still marks what is on offer", async () => {
    const answered = recipe({
      id: "wok",
      matchedIngredients: ["kycklingfilé"],
      missingIngredients: ["broccoli"],
      ingredients: [line("400 g kycklingfilé", ["kycklingfilé"]), line("1 broccoli")],
    });
    const fetchBatch = vi.fn().mockResolvedValue([answered]);

    const [wok] = await searchOwnRecipes(["kycklingfilé", "lök"], pantry, false, fetchBatch);

    expect(fetchBatch).toHaveBeenCalledWith(["kycklingfilé", "lök"]);
    expect(wok.ingredients.map(({ onSale }) => onSale)).toEqual([[], ["broccoli"]]);
    expect(wok.matchedIngredients).toEqual(["broccoli"]);
  });
});

describe("demo mode", () => {
  const data = JSON.parse(readFileSync(new URL("../../../public/demo-data.json", import.meta.url), "utf8")) as DemoData;
  const store = data.stores[0];
  const NOW = new Date("2026-12-02T12:00:00");
  const pantry = demoWeek(data, store, NOW).pantry;

  it("finds the demo recipes that use the items, with what is on offer marked", () => {
    const found = demoOwnRecipes(data, store, ["kycklingfilé"], pantry, NOW);

    expect(found.length).toBeGreaterThan(0);
    expect(found.every((recipe) => recipe.ownItems?.includes("kycklingfilé"))).toBe(true);
    expect(found.some((recipe) => recipe.matchedIngredients.length > 0)).toBe(true);
  });
});
