import { describe, expect, it } from "vitest";
import type { IngredientLine } from "@/lib/recipes/client";
import { recipe } from "@/lib/recipes/fixtures";
import {
  assignSlot,
  EMPTY_PLAN,
  fillWeek,
  markCooked,
  markRated,
  parsePlan,
  savePrices,
  setChecked,
  setHome,
  setPortions,
  type Plan,
} from "./plan";
import { removeRecipe, restoreRecipe } from "./removal";
import { shoppingList } from "./shopping";

const line = (text: string): IngredientLine => ({ text, group: null, note: null, optional: false, onSale: [] });

const wok = recipe({
  id: "wok",
  title: "Kycklingwok",
  servings: "4 portioner",
  ingredients: [line("400 g kycklingfilé"), line("1 broccoli")],
});
const pasta = recipe({
  id: "pasta",
  title: "Broccolipasta",
  servings: "4 portioner",
  ingredients: [line("250 g pasta"), line("1 broccoli")],
});
const soup = recipe({ id: "soppa", title: "Linssoppa", servings: "4 portioner", ingredients: [line("3 dl linser")] });
const week = [wok, pasta, soup];
const pantry = new Map();

const keysOf = (plan: Plan) => shoppingList(plan, week, pantry).flatMap((group) => group.rows.map((row) => row.key));
const rowOf = (plan: Plan, key: string) =>
  shoppingList(plan, week, pantry)
    .flatMap((group) => group.rows)
    .find((row) => row.key === key);

/** Wok, pasta and soup in the basket, on the week's days, the chicken in the cart and the broccoli at home. */
const full = setHome(
  setChecked(
    fillWeek(setPortions(setPortions(setPortions(EMPTY_PLAN, "wok", 4, wok), "pasta", 4, pasta), "soppa", 2, soup)),
    "food:kycklingfilé",
    true,
  ),
  "food:broccoli",
  true,
);

describe("removeRecipe", () => {
  const removed = removeRecipe(full, "wok", week, pantry);

  it("takes the recipe out of the basket, off its days and drops its snapshot", () => {
    expect(removed.items.map((item) => item.recipeId)).toEqual(["pasta", "soppa"]);
    expect(Object.values(removed.slots)).not.toContain("wok");
    expect(Object.values(removed.slots).filter((id) => id === "pasta")).toHaveLength(4);
    expect(Object.keys(removed.recipes)).toEqual(["pasta", "soppa"]);
  });

  it("drops the rows only the recipe needed and their ticks, and shrinks the rows it shared", () => {
    expect(keysOf(full)).toContain("food:kycklingfilé");
    expect(keysOf(removed)).not.toContain("food:kycklingfilé");
    expect(removed.checked).toEqual([]);
    // The broccoli is the pasta's too: one now rather than two, and still at home.
    expect(rowOf(full, "food:broccoli")?.need).toBe("2 st");
    expect(rowOf(removed, "food:broccoli")?.need).toBe("1 st");
    expect(removed.home).toEqual(["food:broccoli"]);
  });

  it("stores nothing of the recipe", () => {
    expect(JSON.stringify(removed)).not.toMatch(/wok|kycklingfilé/);
    expect(parsePlan(JSON.stringify(removed))).toEqual(removed);
  });

  it("empties the plan with the last recipe", () => {
    const one = setChecked(setPortions(EMPTY_PLAN, "soppa", 2, soup), "food:linser", true);
    expect(removeRecipe(one, "soppa", week, pantry)).toEqual(EMPTY_PLAN);
  });

  it("drops no ticks of a recipe no longer in the week, whose rows the list doesn't have", () => {
    const gone = setChecked(setPortions(EMPTY_PLAN, "borta", 2), "food:linser", true);
    expect(removeRecipe(gone, "borta", week, pantry).checked).toEqual(["food:linser"]);
  });
});

describe("restoreRecipe", () => {
  it("puts back exactly the plan before: place, count, days, snapshot, cart and home", () => {
    for (const id of ["wok", "pasta", "soppa"]) {
      const removed = removeRecipe(full, id, week, pantry);
      expect(restoreRecipe(removed, full, id, week, pantry)).toEqual(full);
    }
  });

  it("keeps what changed since: a new tick, a day taken by another recipe", () => {
    const removed = removeRecipe(full, "wok", week, pantry);
    const wokDay = Object.entries(full.slots).find(([, id]) => id === "wok")![0] as keyof Plan["slots"];
    const since = setChecked(assignSlot(setPortions(removed, "soppa", 3), wokDay, "soppa"), "food:linser", true);

    const restored = restoreRecipe(since, full, "wok", week, pantry);

    expect(restored.items).toEqual([
      { recipeId: "wok", portions: 4 },
      { recipeId: "pasta", portions: 4 },
      { recipeId: "soppa", portions: 3 },
    ]);
    expect(restored.slots[wokDay]).toBe("soppa");
    expect(restored.checked).toEqual(["food:kycklingfilé", "food:linser"]);
  });

  it("leaves a shared row where it was put since, rather than where it was before", () => {
    const removed = removeRecipe(full, "wok", week, pantry);
    const backOnList = setHome(removed, "food:broccoli", false);

    expect(restoreRecipe(backOnList, full, "wok", week, pantry).home).toEqual([]);
  });

  it("puts back its saved price and that it was cooked", () => {
    const cooked = markCooked(savePrices(full, { wok: { kronor: 31, exact: false } }), "wok");
    const removed = removeRecipe(cooked, "wok", week, pantry);

    expect(JSON.stringify(removed)).not.toMatch(/wok/);
    expect(restoreRecipe(removed, cooked, "wok", week, pantry)).toEqual(cooked);
  });

  it("changes nothing when the recipe is in the basket again, or never was", () => {
    const removed = removeRecipe(full, "wok", week, pantry);
    const again = setPortions(removed, "wok", 2, wok);

    expect(restoreRecipe(again, full, "wok", week, pantry)).toBe(again);
    expect(restoreRecipe(removed, EMPTY_PLAN, "wok", week, pantry)).toBe(removed);
  });

  it("brings the last recipe back in the same shopping trip, so the rating isn't asked again", () => {
    const one = markRated(setPortions(EMPTY_PLAN, "soppa", 2, soup));
    const emptied = removeRecipe(one, "soppa", week, pantry);

    expect(restoreRecipe(emptied, one, "soppa", week, pantry)).toEqual(one);
  });
});
