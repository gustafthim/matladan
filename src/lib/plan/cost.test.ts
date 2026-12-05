import { describe, expect, it } from "vitest";
import type { IngredientLine, LineProduct } from "@/lib/recipes/client";
import { recipe } from "@/lib/recipes/fixtures";
import { lunchboxPrices, recipeCosts } from "./cost";
import { EMPTY_PLAN, setHome, setPortions } from "./plan";
import { shoppingList, weekTotals } from "./shopping";

const product = (overrides: Partial<LineProduct>): LineProduct => ({
  id: "kycklingfile",
  name: "Kycklingfilé",
  brand: null,
  category: "Kött, chark & fågel > Fågel",
  pack: { amount: 1000, unit: "g" },
  amount: 400,
  price: 119,
  offerPrice: 89,
  offerUntil: null,
  staple: false,
  ...overrides,
});

const line = (text: string, overrides: Partial<IngredientLine> = {}): IngredientLine => ({
  text,
  group: null,
  note: null,
  optional: false,
  onSale: [],
  ...overrides,
});

const onion = product({ id: "lok", name: "Gul lök", category: "Frukt & grönt", amount: 100, price: 15, offerPrice: null });
const stew = recipe({
  id: "gryta",
  title: "Kycklinggryta",
  servings: "4 portioner",
  ingredients: [
    line("400 g kycklingfilé", { product: product({ amount: 400 }) }),
    line("1 gul lök", { product: onion }),
    line("salt", { product: product({ id: "salt", name: "Salt", staple: true, amount: 5 }) }),
  ],
});
const burger = recipe({
  id: "burgare",
  title: "Kycklingburgare",
  servings: "2 portioner",
  ingredients: [line("250 g kycklingfilé", { product: product({ amount: 250 }) })],
});
const recipes = [stew, burger];
const plan = setPortions(setPortions(EMPTY_PLAN, "gryta", 8), "burgare", 2);

describe("recipeCosts", () => {
  it("splits a shared product by what each recipe uses of it, and adds up to the week's cost", () => {
    // Two packs of chicken at 89: the stew uses 800 g of the 1 050 g, the burgers 250 g. The onions are the stew's.
    const [gryta, burgare] = recipeCosts(plan, recipes, new Map());

    expect(gryta).toMatchObject({ recipe: { id: "gryta" }, portions: 8 });
    expect(gryta.cost).toBeCloseTo((178 * 800) / 1050 + 15);
    expect(burgare.cost).toBeCloseTo((178 * 250) / 1050);
    expect(gryta.cost + burgare.cost).toBeCloseTo(weekTotals(shoppingList(plan, recipes, new Map())).cost);
  });

  it("leaves out what is at home", () => {
    const [gryta] = recipeCosts(setHome(plan, "product:lok", true), recipes, new Map());

    expect(gryta.cost).toBeCloseTo((178 * 800) / 1050);
  });

  it("splits a row evenly when the recipes state no amount of it", () => {
    const pantry = new Map([
      [
        "chili",
        [
          {
            chain: "ica",
            store_id: "1",
            product_id: "c",
            name: "Chili",
            brand: null,
            category: "Frukt & grönt",
            price: 12,
            offer_price: 10,
            offer_label: null,
            offer_valid_until: null,
          },
        ],
      ],
    ]);
    const a = recipe({ id: "a", servings: "4 portioner", ingredients: [line("chili", { onSale: ["chili"] })] });
    const b = recipe({ id: "b", servings: "4 portioner", ingredients: [line("chili", { onSale: ["chili"] })] });
    const both = setPortions(setPortions(EMPTY_PLAN, "a", 4), "b", 4);

    expect(recipeCosts(both, [a, b], pantry).map((each) => each.cost)).toEqual([5, 5]);
  });

  it("leaves recipes no longer in the week out", () => {
    expect(recipeCosts(setPortions(plan, "borta", 2), recipes, new Map()).map((each) => each.recipe.id)).toEqual([
      "gryta",
      "burgare",
    ]);
  });
});

describe("lunchboxPrices", () => {
  it("is each recipe's part of the week's cost over its lunchboxes, without what is at home, by recipe id", () => {
    const prices = lunchboxPrices(setHome(plan, "product:lok", true), recipes, new Map());

    expect(Object.keys(prices)).toEqual(["gryta", "burgare"]);
    expect(prices.gryta.kronor).toBeCloseTo((178 * 800) / 1050 / 8);
    expect(prices.burgare.kronor).toBeCloseTo((178 * 250) / 1050 / 2);
    expect(prices.gryta.exact).toBe(true);
  });

  it("is not exact when a row has no price, as with real data", () => {
    const withLemon = recipe({ ...burger, ingredients: [...burger.ingredients, line("1 citron")] });

    expect(lunchboxPrices(plan, [stew, withLemon], new Map()).gryta.exact).toBe(false);
  });
});

describe("recipeCosts with an extra store near", () => {
  // The same recipes priced at a store near, where the chicken is 69 on offer instead of 89.
  const there = [
    recipe({ ...stew, ingredients: stew.ingredients.map((each, index) => (index === 0 ? line(each.text, { product: product({ amount: 400, offerPrice: 69 }) }) : each)) }),
    recipe({ ...burger, ingredients: [line("250 g kycklingfilé", { product: product({ amount: 250, offerPrice: 69 }) })] }),
  ];
  const extra = [
    {
      store: {
        chain: "prisbilla",
        store_id: "112",
        name: "Prisbilla Stockholm Mariatorget",
        address: null,
        postcode: null,
        city: "Stockholm",
        coordinates: { latitude: null, longitude: null },
        available: true,
        tier: "full" as const,
        confirmed_at: null,
      },
      distanceKm: 3.2,
      recipes: new Map(there.map((each) => [each.id, each])),
    },
  ];

  it("counts a row bought there at its price there, and still adds up to the week's cost", () => {
    const [gryta, burgare] = recipeCosts(plan, recipes, new Map(), extra);

    expect(gryta.cost).toBeCloseTo((138 * 800) / 1050 + 15);
    expect(burgare.cost).toBeCloseTo((138 * 250) / 1050);
    const totals = weekTotals(shoppingList(plan, recipes, new Map(), extra));
    expect(gryta.cost + burgare.cost).toBeCloseTo(totals.cost);
    // What the detour saves is saved: 238 usual for the chicken here, 138 there.
    expect(totals).toEqual({ cost: 153, usual: 253, saved: 100, exact: true });
  });

  it("leaves a row bought there out once it is at home", () => {
    const [gryta, burgare] = recipeCosts(setHome(plan, "product:kycklingfile", true), recipes, new Map(), extra);
    expect([gryta.cost, burgare.cost]).toEqual([15, 0]);
  });
});
