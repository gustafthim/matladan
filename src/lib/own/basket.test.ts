import { describe, expect, it } from "vitest";
import { EMPTY_PLAN, setPortions } from "@/lib/plan/plan";
import { recipe } from "@/lib/recipes/fixtures";
import { withOwnRecipes } from "./basket";

const week = [recipe({ id: "wok", title: "Kycklingwok" })];

describe("withOwnRecipes", () => {
  it("adds a basket recipe found for the visitor's own items, as the basket saved it", () => {
    const own = recipe({ id: "paj", title: "Paprikapaj", ownItems: ["paprika"] });
    const plan = setPortions(EMPTY_PLAN, "paj", 4, own);

    expect(withOwnRecipes(week, plan).map(({ id }) => id)).toEqual(["wok", "paj"]);
  });

  it("keeps the week's own copy of a recipe it has, once", () => {
    const plan = setPortions(EMPTY_PLAN, "wok", 4, recipe({ id: "wok", title: "Gammal wok", ownItems: ["kycklingfilé"] }));

    expect(withOwnRecipes(week, plan)).toBe(week);
  });

  // The week's views leave out a basket recipe whose offers are over; only own-item recipes were never in the week.
  it("adds no week recipe that fell out of the week", () => {
    const plan = setPortions(EMPTY_PLAN, "gammal", 4, recipe({ id: "gammal", title: "Förra veckans lax" }));

    expect(withOwnRecipes(week, plan)).toBe(week);
  });
});
