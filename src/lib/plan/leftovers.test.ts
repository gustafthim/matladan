import { describe, expect, it } from "vitest";
import type { OfferRow } from "@/lib/offers/types";
import type { IngredientLine, LineProduct, Recipe } from "@/lib/recipes/client";
import { recipe } from "@/lib/recipes/fixtures";
import { basketLeftovers, boxesText, leftoverMatches, leftoverUses, portionHint } from "./leftovers";
import { EMPTY_PLAN, setPortions, type Plan } from "./plan";
import { shoppingList } from "./shopping";

const product = (overrides: Partial<LineProduct>): LineProduct => ({
  id: "notfars",
  name: "Nötfärs 12 %",
  brand: "Gårdsgott",
  category: "Kött, chark & fågel > Färs",
  pack: { amount: 500, unit: "g" },
  amount: 500,
  price: 89,
  offerPrice: 69,
  offerUntil: null,
  staple: false,
  ...overrides,
});

const onion = (amount: number) =>
  product({
    id: "gul-lok",
    name: "Gul lök",
    category: "Frukt & grönt > Lök",
    pack: { amount: 1000, unit: "g" },
    amount,
    price: 15,
    offerPrice: null,
  });

const line = (text: string, overrides: Partial<IngredientLine> = {}): IngredientLine => ({
  text,
  group: null,
  note: null,
  optional: false,
  onSale: [],
  ...overrides,
});

// Demo recipes: every line has a product, its amount for the recipe's own servings.
const chili = recipe({
  id: "chili",
  title: "Chili con carne",
  servings: "4 portioner",
  ingredients: [
    line("500 g nötfärs", { product: product({ amount: 500 }) }),
    line("1 gul lök", { product: onion(100) }),
    line("salt", { product: product({ id: "salt", name: "Salt", staple: true, amount: 5, pack: { amount: 1000, unit: "g" } }) }),
  ],
});
const tacos = recipe({
  id: "tacos",
  title: "Tacos",
  servings: "2 portioner",
  ingredients: [line("125 g nötfärs", { product: product({ amount: 125 }) })],
});
const beans = (amount: number) =>
  line("1 burk bönor", {
    product: product({ id: "bonor", name: "Svarta bönor", category: "Skafferi", pack: { amount: 400, unit: "g" }, amount, price: 12, offerPrice: null }),
  });
const recipes = [chili, tacos];
const plan = (...items: Array<[string, number]>): Plan =>
  items.reduce((current, [id, portions]) => setPortions(current, id, portions), EMPTY_PLAN);

describe("basketLeftovers", () => {
  it("counts a product bought for two recipes as one stock, the most worth first", () => {
    // 500 g × 2/4 + 125 g × 2/2 = 375 g of one 500 g pack: 125 g left, a quarter of a 69 kr pack.
    const [first, second] = basketLeftovers(plan(["chili", 2], ["tacos", 2]), recipes, new Map());

    expect(first).toMatchObject({ key: "product:notfars", name: "nötfärs", text: "125 g", amount: 125, share: 0.25 });
    expect(first.kronor).toBeCloseTo(17.25);
    // 950 g of a 15 kr net of onions is worth less; the salt is a staple, never bought.
    expect(second).toMatchObject({ name: "gul lök", amount: 950 });
    expect(second.kronor).toBeCloseTo(14.25);
  });

  it("is empty when the packs come out even", () => {
    expect(basketLeftovers(plan(["tacos", 8]), recipes, new Map())).toEqual([]);
  });

  it("counts the spare of a multi-buy bought whole, as the shopping list buys it", () => {
    // Two limes at 6 kr cost more than "3 för 10": the list buys three, and one is left.
    const lime = product({
      id: "lime",
      name: "Lime",
      category: "Frukt & grönt > Frukt",
      pack: { amount: 1, unit: "st" },
      amount: 1,
      price: 6,
      offerPrice: 3.33,
      multiBuy: { count: 3, total: 10, label: "3 för 10 kr" },
    });
    const salsa = recipe({ id: "salsa", servings: "4 portioner", ingredients: [line("1 lime", { product: lime })] });

    expect(shoppingList(plan(["salsa", 8]), [salsa], new Map())[0].rows[0]).toMatchObject({ packs: 3, leftover: "1 st" });
    expect(basketLeftovers(plan(["salsa", 8]), [salsa], new Map())).toEqual([
      expect.objectContaining({ key: "product:lime", amount: 1, text: "1 st" }),
    ]);
  });
});

describe("portionHint", () => {
  it("suggests the count that uses the most valuable leftover up, and says how far it goes", () => {
    // Two lunchboxes use half the pack: 250 g covers 2 more, and four use it all.
    const hint = portionHint(EMPTY_PLAN, recipes, new Map(), chili, 2);

    expect(hint).toMatchObject({ leftover: { name: "nötfärs", text: "250 g" }, covers: 2, suggestion: 4 });
  });

  it("counts the whole basket: a product the basket already uses changes the hint", () => {
    // The tacos take 250 g of the pack, so two chili lunchboxes use it up, and the onions alone are left:
    // they'd make 36 more lunchboxes, a pantry's kind of leftover rather than a hint.
    expect(portionHint(plan(["tacos", 4]), recipes, new Map(), chili, 2)).toBeNull();
  });

  it("counts the recipe at the chosen count, not at what the basket holds of it", () => {
    expect(portionHint(plan(["chili", 4]), recipes, new Map(), chili, 3)).toMatchObject({ covers: 1, suggestion: 4 });
  });

  it("suggests nothing when another product would need an extra pack first", () => {
    // 800 g of beans for four: two lunchboxes use one 400 g can, a third needs another.
    const canned = recipe({ ...chili, id: "canned", ingredients: [...chili.ingredients, beans(800)] });
    const hint = portionHint(EMPTY_PLAN, [canned], new Map(), canned, 2);

    expect(hint).toMatchObject({ leftover: { name: "nötfärs" }, covers: 2, suggestion: null });
  });

  it("looks only a few lunchboxes up", () => {
    // 1 kg of mince, 100 g a lunchbox: one leaves 900 g, nine more, too far to suggest or to count. Six
    // leave 400 g, and nine leave 100 g, a tenth of the pack: used up.
    const big = recipe({
      ...chili,
      id: "big",
      ingredients: [line("400 g nötfärs", { product: product({ pack: { amount: 1000, unit: "g" }, amount: 400 }) })],
    });

    expect(portionHint(EMPTY_PLAN, [big], new Map(), big, 1)).toBeNull();
    expect(portionHint(EMPTY_PLAN, [big], new Map(), big, 6)).toMatchObject({ covers: 4, suggestion: 9 });
  });

  it("rounds what a leftover covers down to halves", () => {
    // 3 × 125 g + 60 g = 435 g: 65 g left, half of a 125 g lunchbox. Four would need a second pack.
    const side = recipe({ id: "side", servings: "1 portion", ingredients: [line("60 g nötfärs", { product: product({ amount: 60 }) })] });
    const hint = portionHint(plan(["side", 1]), [chili, side], new Map(), chili, 3);

    expect(hint).toMatchObject({ leftover: { text: "65 g" }, covers: 0.5, suggestion: null });
  });

  it("works for a recipe the basket has never seen", () => {
    expect(portionHint(EMPTY_PLAN, [], new Map(), chili, 2)).toMatchObject({ suggestion: 4 });
  });
});

describe("leftoverUses", () => {
  it("offers the basket recipe the leftover makes the most more lunchboxes of, in whole ones", () => {
    // 375 g of 500 g: 125 g makes one more chili (125 g each) or two more tacos (62.5 g each).
    const uses = leftoverUses(plan(["chili", 2], ["tacos", 2]), recipes, new Map());

    expect(uses.get("product:notfars")).toMatchObject({ recipeId: "tacos", title: "Tacos", covers: 2, add: 2 });
    // 950 g of onions would make 38 more: too far to be a suggestion.
    expect(uses.has("product:gul-lok")).toBe(false);
  });

  it("says how far half a lunchbox goes, but adds none", () => {
    // 75 g a lunchbox: six take 450 g of the 500 g pack, and the 50 g left is two thirds of one more.
    const light = recipe({ ...chili, id: "light", ingredients: [line("300 g nötfärs", { product: product({ amount: 300 }) })] });
    const uses = leftoverUses(plan(["light", 6]), [light], new Map());

    expect(uses.get("product:notfars")).toMatchObject({ recipeId: "light", covers: 0.5, add: 0 });
  });

  it("adds no lunchbox past the most a recipe can have", () => {
    const uses = leftoverUses(plan(["chili", 99]), recipes, new Map());
    // 99 × 125 g = 12 375 g: 25 packs, 125 g left, one more lunchbox that the basket can't take.
    expect(uses.get("product:notfars")).toMatchObject({ covers: 1, add: 0 });
  });
});

describe("leftoverMatches", () => {
  const bolognese = recipe({
    id: "bolognese",
    title: "Bolognese",
    servings: "4 portioner",
    ingredients: [line("500 g nötfärs", { product: product({ amount: 500 }) }), line("1 gul lök", { product: onion(100) })],
    cost: { perServing: 20, lines: [69, 1.5], usualLines: [89, 1.5] },
  });
  const soup = recipe({ id: "soup", title: "Soppa", servings: "4 portioner", ingredients: [line("1 gul lök", { product: onion(100) })] });

  it("marks the recipes outside the basket that would use a leftover worth a word", () => {
    const matches = leftoverMatches(plan(["chili", 2]), [chili, bolognese, soup], new Map());

    // Bolognese takes all 250 g of the mince left (34.50 kr): 20 kr − 34.50/4 a lunchbox. The soup's
    // 100 g of onions is worth 1.50 kr: not worth a mark. The chili is in the basket already.
    expect([...matches.keys()]).toEqual(["bolognese"]);
    expect(matches.get("bolognese")!.leftover.name).toBe("nötfärs");
    expect(matches.get("bolognese")!.worth).toBeCloseTo(34.5);
    expect(matches.get("bolognese")!.perServing).toBeCloseTo(20 - 34.5 / 4);
  });

  it("marks nothing without leftovers", () => {
    expect(leftoverMatches(plan(["chili", 4]), [chili, bolognese, soup], new Map()).size).toBe(0);
    expect(leftoverMatches(EMPTY_PLAN, [chili, bolognese], new Map()).size).toBe(0);
  });
});

describe("with real data", () => {
  const offer = (overrides: Partial<OfferRow>): OfferRow => ({
    chain: "ica",
    store_id: "1",
    product_id: "p1",
    name: "Nötfärs 12% 500g Scan",
    brand: "Scan",
    category: "Kött, Chark & Fågel > Färs",
    price: 89,
    offer_price: 69,
    offer_label: null,
    offer_valid_until: null,
    ...overrides,
  });
  const realChili: Recipe = recipe({
    id: "real-chili",
    title: "Chili",
    servings: "4 portioner",
    ingredients: [line("500 g nötfärs", { onSale: ["nötfärs"] }), line("1 gul lök"), line("chili", { optional: true })],
  });
  const realTacos: Recipe = recipe({
    id: "real-tacos",
    title: "Tacos",
    servings: "4 portioner",
    ingredients: [line("400 g nötfärs", { onSale: ["nötfärs"] })],
  });

  it("matches lines to the offer's pack and weighs leftovers by their share of it", () => {
    const pantry = new Map([["nötfärs", [offer({})]]]);
    const [leftover] = basketLeftovers(plan(["real-chili", 2]), [realChili], pantry);

    expect(leftover).toMatchObject({ key: "offer:ica:p1", name: "nötfärs", text: "250 g", share: 0.5, kronor: null });
    expect(portionHint(EMPTY_PLAN, [realChili], pantry, realChili, 2)).toMatchObject({ covers: 2, suggestion: 4 });
    // Tacos would take 250 g, half a pack: no prices for a lunchbox, though.
    expect(leftoverMatches(plan(["real-chili", 2]), [realChili, realTacos], pantry).get("real-tacos")).toMatchObject({
      worth: 0.5,
      perServing: null,
    });
  });

  it("has no leftover of an offer whose pack size its name doesn't say, nor of other food", () => {
    const pantry = new Map([["nötfärs", [offer({ name: "Nötfärs" })]]]);

    expect(basketLeftovers(plan(["real-chili", 2]), [realChili], pantry)).toEqual([]);
    expect(portionHint(EMPTY_PLAN, [realChili], pantry, realChili, 2)).toBeNull();
    expect(leftoverUses(plan(["real-chili", 2]), [realChili], pantry).size).toBe(0);
    expect(leftoverMatches(plan(["real-chili", 2]), [realChili, realTacos], pantry).size).toBe(0);
  });
});

describe("boxesText", () => {
  it("writes halves and the plural", () => {
    expect([0.5, 1, 1.5, 2, 2.5].map(boxesText)).toEqual(["½ matlåda", "1 matlåda", "1½ matlådor", "2 matlådor", "2½ matlådor"]);
  });
});
