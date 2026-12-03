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
    { id: "linser", name: "Röda linser", brand: "Odlarna", category: "Skafferi > Pasta, ris & matgryn", pack: { amount: 500, unit: "g" } },
    { id: "lok", name: "Gul lök", brand: "Odlarna", category: "Frukt & grönt > Grönsaker", pack: { amount: 1000, unit: "g" } },
    { id: "salt", name: "Salt", brand: "Odlarna", category: "Skafferi > Kryddor", pack: { amount: 1000, unit: "g" } },
    { id: "lax", name: "Laxfilé", brand: "Odlarna", category: "Fisk & skaldjur > Fisk", pack: { amount: 500, unit: "g" } },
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

  it("also prices each line without the offers, for what the week saves", () => {
    // Linser 250/500 × 26 = 13 at the usual price.
    expect(week.recipes[0].cost?.usualLines).toEqual([13, 3, 0.06]);
  });

  it("names the product, brand and pack behind each line, and the offer's last day", () => {
    const [lentils, onion, salt] = week.recipes[0].ingredients.map((line) => line.product);

    expect(lentils).toMatchObject({ id: "linser", brand: "Odlarna", pack: { amount: 500, unit: "g" }, amount: 250 });
    expect(lentils).toMatchObject({ price: 26, offerPrice: 18, staple: false });
    expect(new Date(lentils!.offerUntil!).getDate()).toBe(4);
    expect(onion).toMatchObject({ offerPrice: null, offerUntil: null });
    expect(salt?.staple).toBe(true);
  });

  it("counts a multi-buy's price only where the recipe alone reaches the bundle", () => {
    const multi = (amount: number, label: string): DemoData => ({
      ...data,
      prices: { "torgboden:100": { ...data.prices["torgboden:100"], lax: { price: 99, offer_price: 80, offer_label: label } } },
      recipes: [{ ...data.recipes[0], ingredients: [{ product: "lax", amount, text: "lax", group: null }] }],
    });
    const laxLine = (amount: number, label: string) => demoWeek(multi(amount, label), store, NOW).recipes[0].cost?.lines[0];

    // One pack of a "2 för 160 kr": the recipe pays the usual 99, so half a pack is 49.50.
    expect(laxLine(250, "2 för 160 kr")).toBeCloseTo(49.5);
    // Two packs reach it: 80 each.
    expect(laxLine(1000, "2 för 160 kr")).toBeCloseTo(160);
    // A plain offer is the offer price, as before.
    expect(laxLine(250, "Veckans pris")).toBeCloseTo(40);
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
