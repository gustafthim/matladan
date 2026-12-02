import { describe, expect, it } from "vitest";
import type { DemoData } from "./data";
import { demoWeek } from "./week";

const store = { chain: "torgboden", store_id: "100" };
const NOW = new Date("2026-12-02T12:00:00");

const data: DemoData = {
  attribution: "Påhittad demodata",
  chains: { torgboden: "Torgboden" },
  stores: [],
  products: [
    { id: "linser", name: "Röda linser", category: "Skafferi > Pasta, ris & matgryn", pack: { amount: 500, unit: "g" } },
    { id: "lok", name: "Gul lök", category: "Frukt & grönt > Grönsaker", pack: { amount: 1000, unit: "g" } },
    { id: "salt", name: "Salt", category: "Skafferi > Kryddor", pack: { amount: 1000, unit: "g" } },
    { id: "lax", name: "Laxfilé", category: "Fisk & skaldjur > Fisk", pack: { amount: 500, unit: "g" } },
  ],
  prices: {
    "torgboden:100": {
      linser: { price: 26, offer_price: 18, offer_label: "Veckans pris", offer_days_left: 3 },
      lok: { price: 15 },
      salt: { price: 12 },
      lax: { price: 99 },
    },
  },
  recipes: [
    {
      id: "lax",
      title: "Laxlåda",
      description: "",
      servings: 2,
      minutes: { prep: 5, cook: 15 },
      categories: [],
      diets: [],
      rating: { value: 4, count: 3 },
      ingredients: [{ product: "lax", amount: 250, text: "250 g lax", group: null }],
      steps: ["Ugnsbaka."],
      notes: [],
    },
    {
      id: "soppa",
      title: "Linssoppa",
      description: "Mustig.",
      servings: 4,
      minutes: { prep: 10, cook: 20 },
      categories: ["soppa"],
      diets: ["vegan"],
      rating: { value: 4.4, count: 12 },
      ingredients: [
        { product: "linser", amount: 250, text: "2,5 dl röda linser", group: null },
        { product: "lok", amount: 200, text: "2 gula lökar", group: null },
        { product: "salt", amount: 5, text: "salt", group: null },
      ],
      steps: ["Fräs löken.", "Koka linserna."],
      notes: [],
    },
  ],
};

describe("demoWeek", () => {
  const week = demoWeek(data, store, NOW);

  it("puts the store's offers in the pantry, with the day the offer ends", () => {
    const [name, offers] = [...week.pantry][0];

    expect(name).toBe("röda linser");
    expect(offers[0]).toMatchObject({ name: "Röda linser", price: 26, offer_price: 18, offer_label: "Veckans pris" });
    expect(new Date(offers[0].offer_valid_until!).getDate()).toBe(4);
  });

  it("serves only recipes with something on offer", () => {
    expect(week.recipes.map((recipe) => recipe.id)).toEqual(["soppa"]);
  });

  it("prices each line by its share of the pack, at the offer price when there is one", () => {
    const soup = week.recipes[0];

    // Linser 250/500 × 18 = 9, lök 200/1000 × 15 = 3, salt 5/1000 × 12 = 0.06; four lunchboxes.
    expect(soup.cost?.lines).toEqual([9, 3, 0.06]);
    expect(soup.cost?.perServing).toBeCloseTo(3.015);
  });

  it("names what is on offer and what to buy, leaving staples like salt out of the list", () => {
    const soup = week.recipes[0];

    expect(soup.matchedIngredients).toEqual(["röda linser"]);
    expect(soup.missingIngredients).toEqual(["gul lök"]);
    expect(soup.ingredients.map((line) => line.onSale)).toEqual([["röda linser"], [], []]);
    expect(soup.minutes.total).toBe(30);
    expect(soup.servings).toBe("4 portioner");
  });
});
