import { describe, expect, it } from "vitest";
import type { OfferRow } from "@/lib/offers/types";
import type { IngredientLine, LineProduct } from "@/lib/recipes/client";
import { recipe } from "@/lib/recipes/fixtures";
import { EMPTY_PLAN, setPortions } from "./plan";
import { arrangeList, shoppingList, weekTotals, type ShoppingGroup, type ShoppingRow } from "./shopping";

const product = (overrides: Partial<LineProduct>): LineProduct => ({
  id: "kycklingfile",
  name: "Kycklingfilé",
  brand: "Ängsgården",
  category: "Kött, chark & fågel > Fågel",
  pack: { amount: 1000, unit: "g" },
  amount: 400,
  price: 119,
  offerPrice: 89,
  offerUntil: "2026-12-06T22:59:59.000Z",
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

describe("shoppingList in demo mode", () => {
  const stew = recipe({
    id: "gryta",
    title: "Kycklinggryta",
    servings: "4 portioner",
    ingredients: [
      line("400 g kycklingfilé", { product: product({ amount: 400 }) }),
      line("1 gul lök", {
        product: product({
          id: "gul-lok",
          name: "Gul lök",
          brand: "Odlarna",
          category: "Frukt & grönt > Lök",
          pack: { amount: 1000, unit: "g" },
          amount: 100,
          price: 15,
          offerPrice: null,
          offerUntil: null,
        }),
      }),
      line("salt", { product: product({ id: "salt", name: "Salt", category: "Skafferi", staple: true, amount: 5 }) }),
    ],
  });
  const burger = recipe({
    id: "burgare",
    title: "Kycklingburgare",
    servings: "2 portioner",
    ingredients: [line("250 g kycklingfilé", { product: product({ amount: 250 }) })],
  });
  const plan = setPortions(setPortions(EMPTY_PLAN, "gryta", 8), "burgare", 2);
  const groups = shoppingList(plan, [stew, burger], new Map());

  it("adds up a product across recipes and buys whole packs of it, with what is left", () => {
    // 400 g × 8/4 + 250 g × 2/2 = 1 050 g: two packs of 1 kg, 950 g left over.
    const chicken = groups[0].rows[0];

    expect(chicken).toMatchObject({
      label: "Kycklingfilé",
      brand: "Ängsgården",
      packs: 2,
      pack: "1\u00a0000 g",
      need: "1\u00a0050 g",
      leftover: "950 g",
      price: 89,
      usualPrice: 119,
      usedIn: ["Kycklinggryta", "Kycklingburgare"],
    });
  });

  it("groups by category, protein first, and leaves kitchen staples out", () => {
    expect(groups.map((group) => group.category)).toEqual(["Kött, chark & fågel", "Frukt & grönt"]);
    expect(groups.flatMap((group) => group.rows.map((row) => row.label))).not.toContain("Salt");
  });

  it("totals the week with and without the offers", () => {
    // Two packs of chicken at 89 (119 usual), one bag of onions at 15.
    expect(weekTotals(groups)).toEqual({ cost: 193, usual: 253, saved: 60, exact: true });
  });

  it("leaves out recipes that are no longer in the week", () => {
    expect(shoppingList(setPortions(EMPTY_PLAN, "borta", 4), [stew], new Map())).toEqual([]);
  });
});

describe("shoppingList with real data", () => {
  const offer = (overrides: Partial<OfferRow>): OfferRow => ({
    chain: "ica",
    store_id: "1",
    product_id: "p1",
    name: "Kycklingbröstfilé Färsk ca 900g Guldfågeln",
    brand: "Guldfågeln",
    category: "Kött, Chark & Fågel > Kyckling & Fågel > Kycklingfilé",
    price: 129,
    offer_price: 99,
    offer_label: null,
    offer_valid_until: "2026-12-07T22:59:59Z",
    ...overrides,
  });
  const pantry = new Map([["kycklingbröstfilé", [offer({})]]]);
  const wok = recipe({
    id: "wok",
    title: "Kycklingwok",
    servings: "4 portioner",
    ingredients: [
      line("600 g kycklingbröst", { onSale: ["kycklingbröstfilé"] }),
      line("1 gul lök"),
      line("2 dl gul lök, hackad"),
      line("chili", { optional: true }),
    ],
  });
  const groups = shoppingList(setPortions(EMPTY_PLAN, "wok", 8), [wok], pantry);

  it("buys the offer's packs, reading the size from its name", () => {
    // 600 g × 2 = 1 200 g: two packs of 900 g.
    expect(groups[0].rows[0]).toMatchObject({ label: "Kycklingbröstfilé Färsk ca 900g Guldfågeln", packs: 2, need: "1\u00a0200 g" });
  });

  it("shows what the week needs of an offer whose pack size its name doesn't say, and counts one pack", () => {
    const unsized = new Map([["kycklingbröstfilé", [offer({ name: "Kycklingfilé" })]]]);
    const rows = shoppingList(setPortions(EMPTY_PLAN, "wok", 8), [wok], unsized)[0].rows;

    expect(rows[0]).toMatchObject({ label: "Kycklingfilé", packs: null, pack: null, need: "1 200 g", price: 99 });
    expect(weekTotals([{ category: "Kött", rows }])).toMatchObject({ cost: 99, saved: 30 });
  });

  it("lists other food by name, adding up what can be added, without a price", () => {
    expect(groups.at(-1)).toEqual({
      category: "Övrigt",
      rows: [
        expect.objectContaining({ label: "gul lök", need: "2 st + 400 ml", packs: null, price: null }),
      ],
    });
  });

  it("totals only the offers, and says so", () => {
    expect(weekTotals(groups)).toEqual({ cost: 198, usual: 258, saved: 60, exact: false });
  });
});

describe("arrangeList", () => {
  const row = (key: string, category: string): ShoppingRow => ({
    key,
    label: key,
    brand: null,
    category,
    packs: 1,
    pack: null,
    need: "1 st",
    leftover: null,
    price: null,
    usualPrice: null,
    until: null,
    usedIn: [],
  });
  const groups: ShoppingGroup[] = [
    { category: "Kött", rows: [row("notfars", "Kött"), row("kyckling", "Kött")] },
    { category: "Frukt & grönt", rows: [row("lok", "Frukt & grönt")] },
  ];
  const keys = (rows: readonly ShoppingRow[]) => rows.map((each) => each.key);

  it("moves bought rows out of their category into Handlat, in the list's order, and counts them", () => {
    const list = arrangeList(groups, ["lok", "notfars"]);

    expect(list.open).toEqual([{ category: "Kött", rows: [groups[0].rows[1]] }]);
    expect(keys(list.bought)).toEqual(["notfars", "lok"]);
    expect(list).toMatchObject({ done: 2, total: 3 });
  });

  it("keeps a bought row in its category while it slides away, but counts it at once", () => {
    const list = arrangeList(groups, ["notfars"], new Map([["notfars", "list"]]));

    expect(keys(list.open[0].rows)).toEqual(["notfars", "kyckling"]);
    expect(list.bought).toEqual([]);
    expect(list.done).toBe(1);
  });

  it("keeps a restored row in Handlat while it slides away, then back in its category", () => {
    const leaving = arrangeList(groups, [], new Map([["lok", "bought"]]));
    expect(keys(leaving.bought)).toEqual(["lok"]);
    expect(leaving.open.map((group) => group.category)).toEqual(["Kött"]);

    expect(arrangeList(groups, []).open).toEqual(groups);
  });

  it("ignores ticks of rows no longer in the week", () => {
    expect(arrangeList(groups, ["gone"])).toMatchObject({ done: 0, total: 3, bought: [] });
  });

  it("has nothing open once everything is bought", () => {
    const list = arrangeList(groups, ["notfars", "kyckling", "lok"]);

    expect(list.open).toEqual([]);
    expect(list.done).toBe(list.total);
  });
});
