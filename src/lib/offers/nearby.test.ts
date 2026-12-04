import { describe, expect, it } from "vitest";
import type { DemoData, DemoPrice } from "@/lib/demo/data";
import { demoRecipes } from "@/lib/demo/week";
import type { Recipe } from "@/lib/recipes/client";
import type { Store } from "@/lib/stores/types";
import { detour, nearbySavings, worthIt, type Neighbour } from "./nearby";

// Priced through demoRecipes, as the app prices them: the offer first, a multi-buy only where it is reached.
const NOW = new Date("2026-12-02T12:00:00");

const PRODUCTS: DemoData["products"] = [
  { id: "lax", name: "Laxfilé", brand: "Havsbris", category: "Fisk & skaldjur > Fisk", pack: { amount: 500, unit: "g" } },
  { id: "gradde", name: "Matlagningsgrädde", brand: "Fjällmjölk", category: "Mejeri, ost & ägg > Grädde", pack: { amount: 250, unit: "ml" } },
  { id: "lok", name: "Gul lök", brand: "Odlarna", category: "Frukt & grönt > Grönsaker", pack: { amount: 1000, unit: "g" } },
  { id: "salt", name: "Salt", brand: "Kryddboden", category: "Skafferi > Kryddor", pack: { amount: 1000, unit: "g" } },
];

/** Two lunchboxes: a pack of salmon, a pack of cream, a tenth of the onions, a whole pack of salt. */
function recipeData(prices: Record<string, Record<string, DemoPrice>>, cream = 250): DemoData {
  return {
    attribution: "Påhittad demodata",
    chains: {},
    stores: [],
    products: PRODUCTS,
    prices,
    recipes: [
      {
        id: "laxlada",
        title: "Laxlåda",
        description: "",
        servings: 2,
        minutes: { prep: 5, cook: 20 },
        categories: [],
        diets: [],
        rating: { value: 4, count: 1 },
        ingredients: [
          { product: "lax", amount: 500, text: "500 g lax", group: null },
          { product: "gradde", amount: cream, text: `${cream / 100} dl grädde`, group: null },
          { product: "lok", amount: 100, text: "1 lök", group: null },
          { product: "salt", amount: 1000, text: "salt", group: null },
        ],
        steps: ["Koka."],
        notes: [],
      },
    ],
  };
}

const HERE: Record<string, DemoPrice> = { lax: { price: 100 }, gradde: { price: 20 }, lok: { price: 15 }, salt: { price: 12 } };

function store(chain: string, store_id: string): Store {
  return {
    chain,
    store_id,
    name: `${chain} ${store_id}`,
    address: null,
    postcode: null,
    city: "Stockholm",
    coordinates: { latitude: null, longitude: null },
    available: true,
    tier: "full",
    confirmed_at: null,
  };
}

/** The recipe at the chosen store, and each other price list as a neighbour this far away, in order. */
function setup(
  here: Record<string, DemoPrice>,
  others: Array<[prices: Record<string, DemoPrice>, distanceKm: number]>,
  cream?: number,
): { recipe: Recipe; neighbours: Neighbour[] } {
  const stores = [store("torgboden", "100"), ...others.map((_, index) => store("prisbilla", String(101 + index)))];
  const prices = Object.fromEntries(
    [here, ...others.map(([list]) => list)].map((list, index) => [`${stores[index].chain}:${stores[index].store_id}`, list]),
  );
  const data = recipeData(prices, cream);
  const priced = (index: number) => demoRecipes(data, stores[index], NOW)[0];
  return {
    recipe: priced(0),
    neighbours: others.map(([, distanceKm], index) => ({
      store: stores[index + 1],
      distanceKm,
      recipes: new Map([["laxlada", priced(index + 1)]]),
    })),
  };
}

const withPrices = (changes: Record<string, DemoPrice>) => ({ ...HERE, ...changes });

describe("nearbySavings", () => {
  it("suggests a line from 5 kr and 10 % off, and not below either", () => {
    // Salmon 5 kr and 5 % off: not enough share. Cream 5 kr and 25 % off: enough. Onions 50 % off of 1.50 kr.
    const { recipe, neighbours } = setup(HERE, [[withPrices({ lax: { price: 95 }, gradde: { price: 15 }, lok: { price: 7.5 } }), 1]]);
    const result = nearbySavings(recipe, neighbours)!;
    expect(result.lines.map((line) => line && Math.round(line.saving))).toEqual([null, 5, null, null]);

    const { recipe: again, neighbours: under } = setup(HERE, [[withPrices({ gradde: { price: 15.1 } }), 1]]);
    expect(nearbySavings(again, under)).toBeNull();
  });

  it("compares shelf price with shelf price, for a chain that is cheaper on the shelf", () => {
    const { recipe, neighbours } = setup(HERE, [[withPrices({ lax: { price: 80 } }), 0.6]]);
    const result = nearbySavings(recipe, neighbours)!;
    expect(result.lines[0]).toMatchObject({ saving: 20, onOffer: false, distanceKm: 0.6 });
    expect(result.lines[0]!.store.store_id).toBe("101");
  });

  it("compares an offer there with the shelf price here", () => {
    const { recipe, neighbours } = setup(HERE, [[withPrices({ lax: { price: 100, offer_price: 70 } }), 1]]);
    expect(nearbySavings(recipe, neighbours)!.lines[0]).toMatchObject({ saving: 30, onOffer: true });
  });

  it("compares a shelf price there with an offer here", () => {
    const { recipe, neighbours } = setup(withPrices({ lax: { price: 100, offer_price: 90 } }), [[withPrices({ lax: { price: 75 } }), 1]]);
    expect(nearbySavings(recipe, neighbours)!.lines[0]).toMatchObject({ saving: 15, onOffer: false });
  });

  it("compares an offer with an offer", () => {
    const { recipe, neighbours } = setup(withPrices({ lax: { price: 100, offer_price: 90 } }), [
      [withPrices({ lax: { price: 110, offer_price: 60 } }), 1],
    ]);
    expect(nearbySavings(recipe, neighbours)!.lines[0]).toMatchObject({ saving: 30, onOffer: true });
  });

  it("counts a multi-buy only where the recipe reaches it", () => {
    const twoFor: DemoPrice = { price: 20, offer_price: 10, offer_label: "2 för 20,00", multi_count: 2, multi_price: 10 };
    // One pack of cream: the "2 för 20" costs what one pack does, so it is the shelf price, no cheaper.
    const one = setup(HERE, [[withPrices({ gradde: twoFor }), 1]]);
    expect(nearbySavings(one.recipe, one.neighbours)).toBeNull();
    // Two packs reach it: 20 kr instead of 40.
    const two = setup(HERE, [[withPrices({ gradde: twoFor }), 1]], 500);
    expect(nearbySavings(two.recipe, two.neighbours)!.lines[1]).toMatchObject({ saving: 20, onOffer: true });
  });

  it("suggests at most two stores, greedily, and each line from the cheapest of them", () => {
    const { recipe, neighbours } = setup(HERE, [
      // Salmon 20 off.
      [withPrices({ lax: { price: 80 } }), 0.6],
      // Cream 8 off.
      [withPrices({ gradde: { price: 12 } }), 1.5],
      // Salmon 15 and cream 6 off: 21 alone, but only 0 and 6 more than the two above.
      [withPrices({ lax: { price: 85 }, gradde: { price: 14 } }), 2],
    ]);
    const result = nearbySavings(recipe, neighbours)!;
    // The third store saves the most alone (21), so it is picked first; then the first adds 5 on the salmon.
    expect(result.stores.map(({ store }) => store.store_id)).toEqual(["101", "103"]);
    expect(result.lines.map((line) => line?.store.store_id ?? null)).toEqual(["101", "103", null, null]);
    expect(result.saving).toBe(26);
  });

  it("gives the price per lunchbox with the stores near, and sums up only from 10 kr", () => {
    const { recipe, neighbours } = setup(HERE, [[withPrices({ lax: { price: 80 } }), 1]]);
    const result = nearbySavings(recipe, neighbours)!;
    expect(result.perServing.here).toBeCloseTo((100 + 20 + 1.5 + 12) / 2);
    expect(result.perServing.nearby).toBeCloseTo((80 + 20 + 1.5 + 12) / 2);
    expect(result.summarize).toBe(true);

    const small = setup(HERE, [[withPrices({ gradde: { price: 14 } }), 1]]);
    expect(nearbySavings(small.recipe, small.neighbours)).toMatchObject({ saving: 6, summarize: false });
  });

  it("counts the lunchboxes chosen: at one of two, 20 kr off is 10", () => {
    const { recipe, neighbours } = setup(HERE, [[withPrices({ lax: { price: 80 }, gradde: { price: 12 } }), 1]]);
    const result = nearbySavings(recipe, neighbours, 1)!;
    // The cream's 8 kr is 4 at one lunchbox, under the line's 5.
    expect(result.lines.map((line) => line && line.saving)).toEqual([10, null, null, null]);
    expect(result.perServing.nearby).toBeCloseTo((80 + 20 + 1.5 + 12) / 2);
  });

  it("leaves out kitchen staples", () => {
    const { recipe, neighbours } = setup(HERE, [[withPrices({ salt: { price: 2 } }), 1]]);
    expect(nearbySavings(recipe, neighbours)).toBeNull();
  });

  it("suggests nothing when the chosen store is already the cheapest", () => {
    const { recipe, neighbours } = setup(HERE, [
      [withPrices({ lax: { price: 110 }, gradde: { price: 25 } }), 1],
      [HERE, 2],
    ]);
    expect(nearbySavings(recipe, neighbours)).toBeNull();
    expect(nearbySavings(recipe, [])).toBeNull();
  });
});

describe("detour (Värt en omväg)", () => {
  it("is the store that saves the most on its own, with the lines it saves on there", () => {
    const { recipe, neighbours } = setup(HERE, [
      // Salmon 20 off.
      [withPrices({ lax: { price: 80 } }), 0.6],
      // Salmon 15 and cream 6 off: 21 on its own.
      [withPrices({ lax: { price: 85 }, gradde: { price: 14 } }), 2],
    ]);
    const best = detour(nearbySavings(recipe, neighbours))!;
    expect(best).toMatchObject({ saving: 21, distanceKm: 2 });
    expect(best.store.store_id).toBe("102");
    // Its own lines, also the salmon that the nearer store sells for even less.
    expect(best.lines.map((line) => line?.saving ?? null)).toEqual([15, 6, null, null]);
  });

  it("only from 15 kr off the recipe, at the lunchboxes chosen", () => {
    const at = (lax: number, portions?: number) => {
      const { recipe, neighbours } = setup(HERE, [[withPrices({ lax: { price: lax } }), 1]]);
      return detour(nearbySavings(recipe, neighbours, portions));
    };
    expect(at(85)).toMatchObject({ saving: 15 });
    expect(at(86)).toBeNull();
    // 15 kr off at two lunchboxes is 7.50 at one.
    expect(at(85, 1)).toBeNull();
    expect(at(85, 4)).toMatchObject({ saving: 30 });
  });

  it("the nearer store wins a tie", () => {
    const { recipe, neighbours } = setup(HERE, [
      [withPrices({ lax: { price: 80 } }), 0.6],
      [withPrices({ lax: { price: 80 } }), 2],
    ]);
    expect(detour(nearbySavings(recipe, neighbours))!.store.store_id).toBe("101");
  });

  it("is none without a store near that saves anything", () => {
    expect(detour(null)).toBeNull();
    const { recipe, neighbours } = setup(HERE, [[HERE, 1]]);
    expect(detour(nearbySavings(recipe, neighbours))).toBeNull();
  });
});

describe("worthIt", () => {
  it("takes 5 kr and 10 %", () => {
    expect(worthIt(5, 50)).toBe(true);
    expect(worthIt(4.99, 20)).toBe(false);
    expect(worthIt(5, 50.1)).toBe(false);
  });
});
