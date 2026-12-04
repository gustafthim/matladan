import { describe, expect, it } from "vitest";
import { recipe } from "@/lib/recipes/fixtures";
import { cookItems } from "./cook";
import { EMPTY_PLAN, setPortions } from "./plan";

const soup = recipe({ id: "soppa", title: "Linssoppa" });
const wok = recipe({ id: "wok", title: "Kycklingwok" });

describe("cookItems", () => {
  it("cooks the basket from its snapshots, in basket order, with the basket's counts", () => {
    const plan = setPortions(setPortions(EMPTY_PLAN, "wok", 8, wok), "soppa", 4, soup);

    expect(cookItems(plan)).toEqual([
      { recipeId: "wok", portions: 8, recipe: wok },
      { recipeId: "soppa", portions: 4, recipe: soup },
    ]);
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
