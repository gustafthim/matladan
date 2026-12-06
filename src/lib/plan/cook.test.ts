import { describe, expect, it } from "vitest";
import { recipe } from "@/lib/recipes/fixtures";
import { cookItems } from "./cook";
import { EMPTY_PLAN, markCooked, savePrices, setPortions } from "./plan";

const soup = recipe({ id: "soppa", title: "Linssoppa" });
const wok = recipe({ id: "wok", title: "Kycklingwok" });

describe("cookItems", () => {
  it("cooks the basket from its snapshots, in basket order, with the basket's counts", () => {
    const plan = setPortions(setPortions(EMPTY_PLAN, "wok", 8, wok), "soppa", 4, soup);

    expect(cookItems(plan)).toEqual([
      { recipeId: "wok", portions: 8, recipe: wok, price: null },
      { recipeId: "soppa", portions: 4, recipe: soup, price: null },
    ]);
  });

  it("leaves out what was cooked", () => {
    const plan = markCooked(setPortions(setPortions(EMPTY_PLAN, "wok", 8, wok), "soppa", 4, soup), "wok");

    expect(cookItems(plan).map((item) => item.recipeId)).toEqual(["soppa"]);
  });

  it("brings the price a lunchbox cost, saved when the shopping list was done, and none for an older basket", () => {
    const plan = setPortions(setPortions(EMPTY_PLAN, "wok", 8, wok), "soppa", 4, soup);
    const priced = savePrices(plan, { wok: { kronor: 31.4, exact: false } });

    expect(cookItems(priced).map((item) => item.price)).toEqual([{ kronor: 31.4, exact: false }, null]);
  });

  it("prefers the snapshot to the week, which may have moved on", () => {
    const plan = setPortions(EMPTY_PLAN, "soppa", 4, soup);

    expect(cookItems(plan, { recipes: [{ ...soup, title: "Ny soppa" }] })[0].recipe).toBe(soup);
  });

  it("falls back to the week for a plan stored without snapshots, and to nothing without the week", () => {
    const plan = setPortions(EMPTY_PLAN, "soppa", 4);

    expect(cookItems(plan, { recipes: [wok, soup] })[0].recipe).toBe(soup);
    expect(cookItems(plan)[0].recipe).toBeNull();
    expect(cookItems(plan, { recipes: [wok] })[0].recipe).toBeNull();
  });
});
