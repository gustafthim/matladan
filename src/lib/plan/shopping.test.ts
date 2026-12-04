import { describe, expect, it } from "vitest";
import type { OfferRow } from "@/lib/offers/types";
import type { IngredientLine, LineProduct } from "@/lib/recipes/client";
import { recipe } from "@/lib/recipes/fixtures";
import { EMPTY_PLAN, setPortions } from "./plan";
import { arrangeList, purchase, shoppingList, weekTotals, type ShoppingGroup, type ShoppingRow } from "./shopping";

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

  it("leaves what is at home out of the totals, and they stay exact", () => {
    expect(weekTotals(groups, ["product:gul-lok"])).toEqual({ cost: 178, usual: 238, saved: 60, exact: true });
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

  it("buys a members-only offer at the price everyone pays, and shows the member price beside it", () => {
    const stammis = new Map([["kycklingbröstfilé", [offer({ offer_price: 99, member_price: 99 })]]]);
    const member = shoppingList(setPortions(EMPTY_PLAN, "wok", 8), [wok], stammis);

    expect(member[0].rows[0]).toMatchObject({ price: 129, usualPrice: 129, member: { price: 99, name: "Stammispris" }, cost: 258 });
    expect(weekTotals(member)).toMatchObject({ cost: 258, saved: 0 });
    expect(groups[0].rows[0]).toMatchObject({ price: 99, member: null });
  });

  it("picks the offer everyone gets over a members-only one that looks cheaper", () => {
    const both = new Map([
      [
        "kycklingbröstfilé",
        [offer({ product_id: "stammis", offer_price: 89, member_price: 89 }), offer({ product_id: "alla", offer_price: 99 })],
      ],
    ]);

    expect(shoppingList(setPortions(EMPTY_PLAN, "wok", 8), [wok], both)[0].rows[0].key).toBe("offer:ica:alla");
  });
});

describe("multi-buys", () => {
  const cream = (overrides: Partial<OfferRow> = {}): OfferRow => ({
    chain: "willys",
    store_id: "1",
    product_id: "cf",
    name: "Crème fraiche 34% 2 dl",
    brand: "Arla",
    category: "Mejeri, ost & ägg > Grädde",
    price: 16.9,
    // Whether this is one item's price or the bundle's, nothing says: the label does.
    offer_price: 12.5,
    offer_label: "2 för 25",
    offer_valid_until: null,
    ...overrides,
  });
  const sauce = recipe({ id: "sas", title: "Pasta", servings: "4 portioner", ingredients: [line("1 dl crème fraiche", { onSale: ["crème fraiche"] })] });
  const listFor = (portions: number, offer = cream()) =>
    shoppingList(setPortions(EMPTY_PLAN, "sas", portions), [sauce], new Map([["crème fraiche", [offer]]]));

  it("counts one item of a 2-for at the usual price, so it saves nothing", () => {
    const groups = listFor(4);

    expect(groups[0].rows[0]).toMatchObject({
      packs: 1,
      price: 16.9,
      cost: 16.9,
      usualCost: 16.9,
      offer: { label: "2 för 25 kr", count: 2, total: 25, deal: "usual", need: 1 },
    });
    expect(weekTotals(groups)).toMatchObject({ cost: 16.9, saved: 0 });
  });

  it("counts the multi-buy when the week reaches it", () => {
    const groups = listFor(12);

    expect(groups[0].rows[0]).toMatchObject({ packs: 2, cost: 25, offer: { deal: "deal", need: 2 } });
    expect(weekTotals(groups).saved).toBeCloseTo(8.8);
  });

  it("buys the whole bundle when it costs less than the items needed, and counts the spare as left over", () => {
    // Two at 6 kr are 12 kr; three are 10 kr.
    const lime = cream({ name: "Lime 1 st", price: 6, offer_price: null, offer_label: "3 för 10" });
    const salsa = recipe({ id: "salsa", servings: "4 portioner", ingredients: [line("1 lime", { onSale: ["lime"] })] });
    const row = shoppingList(setPortions(EMPTY_PLAN, "salsa", 8), [salsa], new Map([["lime", [lime]]]))[0].rows[0];

    expect(row).toMatchObject({ packs: 3, cost: 10, usualCost: 12, leftover: "1 st", offer: { deal: "bundle", need: 2 } });
  });

  it("does the same in demo mode, where the product carries the multi-buy", () => {
    const pasta = recipe({
      id: "sas",
      servings: "4 portioner",
      ingredients: [
        line("1 dl crème fraiche", {
          product: product({
            id: "cf",
            name: "Crème fraiche",
            category: "Mejeri, ost & ägg",
            pack: { amount: 200, unit: "ml" },
            amount: 100,
            price: 16.9,
            offerPrice: 12.5,
            multiBuy: { count: 2, total: 25, label: "2 för 25 kr" },
          }),
        }),
      ],
    });
    const one = shoppingList(setPortions(EMPTY_PLAN, "sas", 4), [pasta], new Map())[0].rows[0];
    const two = shoppingList(setPortions(EMPTY_PLAN, "sas", 12), [pasta], new Map())[0].rows[0];

    expect(one).toMatchObject({ packs: 1, cost: 16.9, offer: { deal: "usual" } });
    expect(two).toMatchObject({ packs: 2, cost: 25, usualCost: 33.8, offer: { deal: "deal" } });
  });
});

describe("purchase", () => {
  const threeFor10 = { count: 3, total: 10, label: "3 för 10 kr" };

  it("buys plain packs at the pack price, and the usual price without the offer", () => {
    expect(purchase(2, 89, 119, null)).toEqual({ packs: 2, cost: 178, usualCost: 238, deal: null });
    expect(purchase(null, 15, 25, null)).toEqual({ packs: null, cost: 15, usualCost: 25, deal: null });
    expect(purchase(2, null, null, null)).toEqual({ packs: 2, cost: null, usualCost: null, deal: null });
  });

  it("pays the usual price below the bundle, unless the bundle costs less", () => {
    expect(purchase(1, 5, 5, threeFor10)).toEqual({ packs: 1, cost: 5, usualCost: 5, deal: "usual" });
    expect(purchase(2, 4, 4, threeFor10)).toEqual({ packs: 2, cost: 8, usualCost: 8, deal: "usual" });
    expect(purchase(2, 6, 6, threeFor10)).toEqual({ packs: 3, cost: 10, usualCost: 12, deal: "bundle" });
  });

  it("buys whole bundles at the offer and the rest at the usual price", () => {
    expect(purchase(3, 5, 5, threeFor10)).toEqual({ packs: 3, cost: 10, usualCost: 15, deal: "deal" });
    expect(purchase(4, 5, 5, threeFor10)).toEqual({ packs: 4, cost: 15, usualCost: 20, deal: "deal" });
    expect(purchase(5, 5, 5, threeFor10)).toEqual({ packs: 5, cost: 20, usualCost: 25, deal: "deal" });
  });

  it("counts one pack when the count is unknown", () => {
    expect(purchase(null, 5, 5, threeFor10)).toEqual({ packs: null, cost: 5, usualCost: 5, deal: "usual" });
  });

  it("buys the bundle when it is the only price known, and counts no saving", () => {
    expect(purchase(1, null, null, threeFor10)).toEqual({ packs: 3, cost: 10, usualCost: 10, deal: "unpriced" });
    expect(purchase(3, null, null, threeFor10)).toEqual({ packs: 3, cost: 10, usualCost: 10, deal: "deal" });
  });

  it("ignores a bundle that costs as much as its items one by one", () => {
    expect(purchase(2, 5, 5, { count: 2, total: 10, label: "2 för 10 kr" })).toMatchObject({ cost: 10, deal: "usual" });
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
    offer: null,
    cost: null,
    usualCost: null,
    until: null,
    member: null,
    usedIn: [],
  });
  const groups: ShoppingGroup[] = [
    { category: "Kött", rows: [row("notfars", "Kött"), row("kyckling", "Kött")] },
    { category: "Frukt & grönt", rows: [row("lok", "Frukt & grönt")] },
  ];
  const keys = (rows: readonly ShoppingRow[]) => rows.map((each) => each.key);
  const ticks = (checked: string[], home: string[] = []) => ({ checked, home });

  it("moves rows in the cart out of their category into I korgen, in the list's order, and counts them", () => {
    const list = arrangeList(groups, ticks(["lok", "notfars"]));

    expect(list.open).toEqual([{ category: "Kött", rows: [groups[0].rows[1]] }]);
    expect(keys(list.bought)).toEqual(["notfars", "lok"]);
    expect(list.home).toEqual([]);
    expect(list).toMatchObject({ done: 2, total: 3 });
  });

  it("moves rows at home into Hemma, and counts them as done", () => {
    const list = arrangeList(groups, ticks(["notfars"], ["lok"]));

    expect(keys(list.bought)).toEqual(["notfars"]);
    expect(keys(list.home)).toEqual(["lok"]);
    expect(list.open.map((group) => group.category)).toEqual(["Kött"]);
    expect(list.done).toBe(2);
  });

  it("keeps a row in its category while it slides away, but counts it at once", () => {
    const list = arrangeList(groups, ticks(["notfars"]), new Map([["notfars", "list"]]));

    expect(keys(list.open[0].rows)).toEqual(["notfars", "kyckling"]);
    expect(list.bought).toEqual([]);
    expect(list.done).toBe(1);
  });

  it("keeps a restored row in its section while it slides away, then back in its category", () => {
    const fromCart = arrangeList(groups, ticks([]), new Map([["lok", "bought"]]));
    expect(keys(fromCart.bought)).toEqual(["lok"]);
    expect(fromCart.open.map((group) => group.category)).toEqual(["Kött"]);

    const fromHome = arrangeList(groups, ticks([]), new Map([["lok", "home"]]));
    expect(keys(fromHome.home)).toEqual(["lok"]);

    expect(arrangeList(groups, ticks([])).open).toEqual(groups);
  });

  it("ignores ticks of rows no longer in the week", () => {
    expect(arrangeList(groups, ticks(["gone"], ["away"]))).toMatchObject({ done: 0, total: 3, bought: [], home: [] });
  });

  it("has nothing open once everything is in the cart or at home", () => {
    const list = arrangeList(groups, ticks(["notfars", "kyckling"], ["lok"]));

    expect(list.open).toEqual([]);
    expect(list.done).toBe(list.total);
  });
});

describe("shoppingList with extra stores near", () => {
  const onion = (overrides: Partial<LineProduct> = {}) =>
    product({
      id: "gul-lok",
      name: "Gul lök",
      brand: "Odlarna",
      category: "Frukt & grönt > Lök",
      amount: 100,
      price: 15,
      offerPrice: null,
      offerUntil: null,
      ...overrides,
    });
  /** The stew and the burgers with these prices: at the chosen store, or at a store near. */
  const recipesAt = (chicken: Partial<LineProduct> = {}, onions: Partial<LineProduct> = {}) => [
    recipe({
      id: "gryta",
      title: "Kycklinggryta",
      servings: "4 portioner",
      ingredients: [
        line("400 g kycklingfilé", { product: product({ amount: 400, ...chicken }) }),
        line("1 gul lök", { product: onion(onions) }),
      ],
    }),
    recipe({
      id: "burgare",
      title: "Kycklingburgare",
      servings: "2 portioner",
      ingredients: [line("250 g kycklingfilé", { product: product({ amount: 250, ...chicken }) })],
    }),
  ];
  const store = (chain: string, store_id: string, distanceKm: number) => ({
    store: {
      chain,
      store_id,
      name: `${chain} Stockholm ${store_id}`,
      address: null,
      postcode: null,
      city: "Stockholm",
      coordinates: { latitude: null, longitude: null },
      available: true,
      tier: "full" as const,
      confirmed_at: null,
    },
    distanceKm,
  });
  const near = (where: ReturnType<typeof store>, chicken: Partial<LineProduct>, onions: Partial<LineProduct> = {}) => ({
    ...where,
    recipes: new Map(recipesAt(chicken, onions).map((each) => [each.id, each])),
  });
  const here = recipesAt();
  // 1 050 g of chicken: two packs, at 89 on offer here (119 usual); a bag of onions at 15.
  const plan = setPortions(setPortions(EMPTY_PLAN, "gryta", 8), "burgare", 2);
  const prisbilla = store("prisbilla", "112", 1.5);
  const torgboden = store("torgboden", "100", 3.6);
  const labels = (groups: ShoppingGroup[]) => groups.map((group) => [group.category, group.rows.map((row) => row.label)]);

  it("moves a row that costs less at an extra store to that store's group, at its prices there", () => {
    // Chicken at 69 there: 138 kr instead of 178. Onions at 14: a krona less, not worth it.
    const groups = shoppingList(plan, here, new Map(), [near(prisbilla, { offerPrice: 69 }, { price: 14 })]);

    expect(labels(groups)).toEqual([
      ["Frukt & grönt", ["Gul lök"]],
      ["Hos prisbilla 112 · 1,5 km", ["Kycklingfilé"]],
    ]);
    expect(groups[1].at).toMatchObject({ store: { chain: "prisbilla" }, distanceKm: 1.5 });
    // Its prices there; the usual cost is the chosen store's, so what the detour saves is saved.
    expect(groups[1].rows[0]).toMatchObject({ key: "product:kycklingfile", packs: 2, price: 69, usualPrice: 119, cost: 138, usualCost: 238 });
    expect(groups[0].rows[0]).toMatchObject({ price: 15, cost: 15 });
    expect(weekTotals(groups)).toEqual({ cost: 153, usual: 253, saved: 100, exact: true });
  });

  it("decides on the row's whole cost, all its recipes counted, by the recipe's rule: 5 kr and 10 %", () => {
    // 5 kr a pack less is 10 kr of 178: under 10 %. 9 kr a pack is 18 kr: over.
    expect(labels(shoppingList(plan, here, new Map(), [near(prisbilla, { offerPrice: 84 })])).map(([name]) => name)).toEqual([
      "Kött, chark & fågel",
      "Frukt & grönt",
    ]);
    const cheaper = shoppingList(plan, here, new Map(), [near(prisbilla, { offerPrice: 80 })]);
    expect(cheaper.at(-1)).toMatchObject({ at: { distanceKm: 1.5 }, rows: [{ label: "Kycklingfilé", cost: 160 }] });
  });

  it("counts a multi-buy there only where the week reaches it", () => {
    const twoFor = { price: 119, offerPrice: 75, multiBuy: { count: 2, total: 150, label: "2 för 150 kr" } };
    const groups = shoppingList(plan, here, new Map(), [near(prisbilla, twoFor)]);
    expect(groups.at(-1)!.rows[0]).toMatchObject({ packs: 2, cost: 150, usualCost: 238, offer: { deal: "deal", need: 2 } });

    // The stew alone needs one pack: the 2-for there is its usual 119, dearer than 89 here.
    const one = setPortions(EMPTY_PLAN, "gryta", 4);
    expect(shoppingList(one, here, new Map(), [near(prisbilla, twoFor)]).some((group) => group.at)).toBe(false);
  });

  it("buys each row at the extra store that saves the most on it, in their order, two at most", () => {
    const groups = shoppingList(plan, here, new Map(), [
      near(prisbilla, { offerPrice: 79 }, { price: 9 }),
      near(torgboden, { offerPrice: 69 }, { price: 10 }),
      near(store("hornboden", "113", 4), { offerPrice: 49 }, { price: 1 }),
    ]);
    expect(labels(groups)).toEqual([
      ["Hos prisbilla 112 · 1,5 km", ["Gul lök"]],
      ["Hos torgboden 100 · 3,6 km", ["Kycklingfilé"]],
    ]);
  });

  it("keeps a row the store near doesn't have, or has as another product, at the chosen store", () => {
    const other = near(prisbilla, { id: "kycklinglarfile", offerPrice: 49 });
    expect(shoppingList(plan, here, new Map(), [other]).some((group) => group.at)).toBe(false);
    const without = { ...prisbilla, recipes: new Map() };
    expect(shoppingList(plan, here, new Map(), [without])).toEqual(shoppingList(plan, here, new Map()));
  });

  it("puts the extra store's rows in the cart and at home as any other, and leaves them out of the cost at home", () => {
    const groups = shoppingList(plan, here, new Map(), [near(prisbilla, { offerPrice: 69 })]);
    const chicken = "product:kycklingfile";

    const bought = arrangeList(groups, { checked: [chicken], home: [] });
    expect(bought.open.map((group) => group.category)).toEqual(["Frukt & grönt"]);
    expect(bought.bought).toEqual([expect.objectContaining({ key: chicken, cost: 138 })]);
    expect(bought).toMatchObject({ done: 1, total: 2 });

    const atHome = arrangeList(groups, { checked: [], home: [chicken] });
    expect(atHome.home.map((row) => row.key)).toEqual([chicken]);
    expect(weekTotals(groups, [chicken])).toEqual({ cost: 15, usual: 15, saved: 0, exact: true });
  });
});
