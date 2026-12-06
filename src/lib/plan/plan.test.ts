import { describe, expect, it } from "vitest";
import {
  assignSlot,
  EMPTY_PLAN,
  fillWeek,
  markCooked,
  markRated,
  MAX_PORTIONS,
  parsePlan,
  placed,
  placeRows,
  remaining,
  removeItem,
  savePrices,
  setPortions,
  SLOTS,
  setChecked,
  setHome,
  totalPortions,
  weekDates,
} from "./plan";
import { recipe } from "@/lib/recipes/fixtures";

describe("weekDates", () => {
  const day = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

  it("is Monday to Sunday of the week today is in, across a month's end", () => {
    // Thursday 3 December 2026.
    expect(weekDates(new Date(2026, 11, 3, 13, 30)).map(day)).toEqual([
      "2026-11-30",
      "2026-12-1",
      "2026-12-2",
      "2026-12-3",
      "2026-12-4",
      "2026-12-5",
      "2026-12-6",
    ]);
  });

  it("counts a Sunday as the last day of its week, not the first of the next", () => {
    expect(day(weekDates(new Date(2026, 11, 6, 23, 59))[0])).toBe("2026-11-30");
    expect(day(weekDates(new Date(2026, 11, 7, 0, 1))[0])).toBe("2026-12-7");
  });
});

const withSoupAndWok = setPortions(setPortions(EMPTY_PLAN, "soppa", 3), "wok", 2);

describe("setPortions", () => {
  it("adds a recipe, changes its count and removes it at 0", () => {
    expect(withSoupAndWok.items).toEqual([
      { recipeId: "soppa", portions: 3 },
      { recipeId: "wok", portions: 2 },
    ]);
    expect(totalPortions(withSoupAndWok)).toBe(5);
    expect(setPortions(withSoupAndWok, "soppa", 0).items).toEqual([{ recipeId: "wok", portions: 2 }]);
    expect(setPortions(EMPTY_PLAN, "soppa", 500).items[0].portions).toBe(MAX_PORTIONS);
  });

  it("takes the recipe off the last days when there are fewer lunchboxes than days", () => {
    const placedThree = fillWeek(setPortions(EMPTY_PLAN, "soppa", 3));

    const fewer = setPortions(placedThree, "soppa", 1);

    expect(fewer.slots).toEqual({ "mon-lunch": "soppa" });
  });
});

describe("assignSlot", () => {
  it("puts a lunchbox on a day, and not one more than there are", () => {
    let plan = assignSlot(withSoupAndWok, "mon-lunch", "wok");
    plan = assignSlot(plan, "mon-dinner", "wok");
    plan = assignSlot(plan, "tue-lunch", "wok");

    expect(placed(plan, "wok")).toBe(2);
    expect(remaining(plan, "wok")).toBe(0);
    expect(plan.slots["tue-lunch"]).toBeUndefined();
  });

  it("empties a slot", () => {
    const plan = assignSlot(assignSlot(withSoupAndWok, "mon-lunch", "wok"), "mon-lunch", null);

    expect(plan.slots).toEqual({});
  });
});

describe("fillWeek", () => {
  it("fills the empty slots in order, the recipes taking turns, and keeps what is already placed", () => {
    const plan = fillWeek(assignSlot(withSoupAndWok, "mon-lunch", "wok"));

    expect(SLOTS.slice(0, 6).map((slot) => plan.slots[slot] ?? null)).toEqual([
      "wok",
      "soppa",
      "wok",
      "soppa",
      "soppa",
      null,
    ]);
  });
});

describe("removeItem", () => {
  it("also takes the recipe off every day", () => {
    const plan = removeItem(fillWeek(withSoupAndWok), "soppa");

    expect(Object.values(plan.slots)).toEqual(["wok", "wok"]);
  });
});

describe("setChecked", () => {
  it("ticks a row off and back on", () => {
    const once = setChecked(EMPTY_PLAN, "notfars", true);

    expect(once.checked).toEqual(["notfars"]);
    expect(setChecked(once, "notfars", false).checked).toEqual([]);
  });

  it("changes nothing when the row already is that way", () => {
    const once = setChecked(EMPTY_PLAN, "notfars", true);

    expect(setChecked(once, "notfars", true)).toBe(once);
    expect(setChecked(EMPTY_PLAN, "notfars", false)).toBe(EMPTY_PLAN);
  });

  it("takes a row in the cart off Hemma", () => {
    const plan = setChecked(setHome(EMPTY_PLAN, "lime", true), "lime", true);

    expect(plan).toMatchObject({ checked: ["lime"], home: [] });
  });
});

describe("setHome", () => {
  it("puts a row at home and back on the list", () => {
    const once = setHome(EMPTY_PLAN, "fetaost", true);

    expect(once).toMatchObject({ checked: [], home: ["fetaost"] });
    expect(setHome(once, "fetaost", false).home).toEqual([]);
    expect(setHome(once, "fetaost", true)).toBe(once);
  });

  it("takes a row at home out of the cart", () => {
    const plan = setHome(setChecked(EMPTY_PLAN, "fetaost", true), "fetaost", true);

    expect(plan).toMatchObject({ checked: [], home: ["fetaost"] });
  });
});

describe("placeRows", () => {
  const shopped = setHome(setChecked(setChecked(EMPTY_PLAN, "lime", true), "notfars", true), "fetaost", true);

  it("puts every row back on the list, from the cart and from home, and leaves the others", () => {
    const back = placeRows(shopped, ["lime", "fetaost"], "list");
    expect(back.checked).toEqual(["notfars"]);
    expect(back.home).toEqual([]);
  });

  it("puts them back where they were, as an undo does", () => {
    const back = placeRows(shopped, ["lime", "notfars"], "list");
    const undone = placeRows(back, ["lime", "notfars"], "bought");
    expect(undone.checked).toEqual(["lime", "notfars"]);
    expect(undone.home).toEqual(["fetaost"]);
  });

  it("moves rows between the cart and home, and changes nothing for rows already there", () => {
    const home = placeRows(shopped, ["lime"], "home");
    expect(home.checked).toEqual(["notfars"]);
    expect(home.home).toEqual(["fetaost", "lime"]);
    expect(placeRows(shopped, ["fetaost"], "home")).toBe(shopped);
    expect(placeRows(shopped, [], "list")).toBe(shopped);
  });
});

describe("parsePlan", () => {
  it("reads back what was stored", () => {
    const plan = setHome(setChecked(fillWeek(withSoupAndWok), "notfars", true), "lime", true);

    expect(parsePlan(JSON.stringify(plan))).toEqual(plan);
  });

  it("drops what doesn't fit the shape, and reads nothing as the empty plan", () => {
    const stored = JSON.stringify({
      items: [{ recipeId: "soppa", portions: 2 }, { recipeId: "wok", portions: -1 }, { portions: 3 }],
      slots: { "mon-lunch": "soppa", "tue-lunch": "wok", "xyz-lunch": "soppa" },
      checked: ["a", 3],
    });

    expect(parsePlan(stored)).toEqual({
      items: [{ recipeId: "soppa", portions: 2 }],
      slots: { "mon-lunch": "soppa" },
      checked: ["a"],
      home: [],
      recipes: {},
      cooked: [],
      prices: {},
      rated: false,
    });
    expect(parsePlan(JSON.stringify({ checked: ["a"], home: ["a", "b", null] })).home).toEqual(["b"]);
    expect(parsePlan("{")).toEqual(EMPTY_PLAN);
    expect(parsePlan(null)).toEqual(EMPTY_PLAN);
  });

  it("reads a plan stored before the recipe snapshots with none", () => {
    const stored = JSON.stringify({ items: [{ recipeId: "soppa", portions: 2 }], slots: {}, checked: [] });

    expect(parsePlan(stored).recipes).toEqual({});
  });

  it("keeps the snapshots of the basket's recipes, and drops the rest and what isn't a recipe", () => {
    const stored = JSON.stringify({
      items: [
        { recipeId: "soppa", portions: 2 },
        { recipeId: "wok", portions: 1 },
      ],
      slots: {},
      checked: [],
      recipes: { soppa: soup, wok: { id: "wok", title: "Wok" }, gone: recipe({ id: "gone" }), other: soup },
    });

    expect(parsePlan(stored).recipes).toEqual({ soppa: soup });
  });

  it("reads a plan stored before cooked recipes and saved prices with neither", () => {
    const stored = JSON.stringify({ items: [{ recipeId: "soppa", portions: 2 }], slots: {}, checked: [] });

    expect(parsePlan(stored)).toMatchObject({ cooked: [], prices: {} });
  });

  it("keeps what was cooked and the prices of the basket's recipes, and drops the rest and what isn't a price", () => {
    const stored = JSON.stringify({
      items: [
        { recipeId: "soppa", portions: 2 },
        { recipeId: "wok", portions: 1 },
        { recipeId: "pasta", portions: 1 },
      ],
      slots: {},
      checked: [],
      cooked: ["soppa", "gone", 3],
      prices: {
        soppa: { kronor: 27.5, exact: false },
        wok: { kronor: "27", exact: true },
        pasta: { kronor: -1, exact: true },
        gone: { kronor: 12, exact: true },
      },
    });

    expect(parsePlan(stored)).toMatchObject({ cooked: ["soppa"], prices: { soppa: { kronor: 27.5, exact: false } } });
  });
});

describe("markCooked", () => {
  it("hides the recipe from Laga and leaves the basket, the week and the list as they were", () => {
    const plan = setChecked(fillWeek(withSoupAndWok), "notfars", true);
    const cooked = markCooked(plan, "soppa");

    expect(cooked.cooked).toEqual(["soppa"]);
    expect({ ...cooked, cooked: [] }).toEqual(plan);
    expect(markCooked(cooked, "soppa")).toBe(cooked);
    expect(parsePlan(JSON.stringify(cooked))).toEqual(cooked);
  });

  it("is forgotten with the recipe out of the basket, so it comes back to Laga if put in again", () => {
    const cooked = markCooked(withSoupAndWok, "soppa");

    expect(removeItem(cooked, "soppa").cooked).toEqual([]);
    expect(setPortions(cooked, "soppa", 0).cooked).toEqual([]);
  });
});

describe("savePrices", () => {
  it("saves the prices of the basket's recipes over those saved before, and none for a recipe out of it", () => {
    const first = savePrices(withSoupAndWok, { soppa: { kronor: 20, exact: true }, wok: { kronor: 30, exact: true } });
    const second = savePrices(first, { soppa: { kronor: 22, exact: true }, gone: { kronor: 5, exact: true } });

    expect(second.prices).toEqual({ soppa: { kronor: 22, exact: true }, wok: { kronor: 30, exact: true } });
    expect(parsePlan(JSON.stringify(second))).toEqual(second);
  });

  it("is the same plan when nothing changes, so nothing is stored again", () => {
    const plan = savePrices(withSoupAndWok, { soppa: { kronor: 20, exact: true } });

    expect(savePrices(plan, { soppa: { kronor: 20, exact: true } })).toBe(plan);
  });

  it("go with the recipe out of the basket", () => {
    const plan = savePrices(withSoupAndWok, { soppa: { kronor: 20, exact: true }, wok: { kronor: 30, exact: true } });

    expect(removeItem(plan, "soppa").prices).toEqual({ wok: { kronor: 30, exact: true } });
  });
});

const soup = recipe({ id: "soppa", title: "Linssoppa" });

describe("rated", () => {
  const rated = markRated(withSoupAndWok);

  it("is asked once a shopping trip: a changed count or a recipe more keeps the answer", () => {
    expect(withSoupAndWok.rated).toBe(false);
    expect(rated.rated).toBe(true);
    expect(markRated(rated)).toBe(rated);
    expect(setPortions(rated, "soppa", 5).rated).toBe(true);
    expect(setPortions(rated, "pasta", 2).rated).toBe(true);
    expect(setChecked(rated, "linser", true).rated).toBe(true);
  });

  it("is asked again when the emptied basket is filled again, not when its last recipe comes back", () => {
    const emptied = removeItem(removeItem(rated, "soppa"), "wok");

    expect(emptied.rated).toBe(true);
    expect(setPortions(emptied, "pasta", 2).rated).toBe(false);
    expect(setPortions(EMPTY_PLAN, "pasta", 2).rated).toBe(false);
  });

  it("is kept in storage, and a plan stored before it reads as not rated", () => {
    expect(parsePlan(JSON.stringify(rated)).rated).toBe(true);
    expect(parsePlan(JSON.stringify({ ...rated, rated: undefined })).rated).toBe(false);
    expect(parsePlan(JSON.stringify({ ...rated, rated: "yes" })).rated).toBe(false);
  });
});

describe("recipe snapshots", () => {
  it("are saved when the recipe goes into the basket", () => {
    const plan = setPortions(EMPTY_PLAN, "soppa", 4, soup);

    expect(plan.recipes).toEqual({ soppa: soup });
    expect(parsePlan(JSON.stringify(plan))).toEqual(plan);
  });

  it("are kept when the count changes, and refreshed when the recipe comes with it", () => {
    const plan = setPortions(EMPTY_PLAN, "soppa", 4, soup);
    const newer = { ...soup, title: "Linssoppa med citron" };

    expect(setPortions(plan, "soppa", 6).recipes).toEqual({ soppa: soup });
    expect(setPortions(plan, "soppa", 6, newer).recipes).toEqual({ soppa: newer });
    expect(fillWeek(plan).recipes).toBe(plan.recipes);
    expect(setChecked(plan, "linser", true).recipes).toBe(plan.recipes);
  });

  it("go with the recipe out of the basket", () => {
    const plan = setPortions(setPortions(EMPTY_PLAN, "soppa", 4, soup), "wok", 2, recipe({ id: "wok" }));

    expect(Object.keys(setPortions(plan, "soppa", 0).recipes)).toEqual(["wok"]);
    expect(Object.keys(removeItem(plan, "wok").recipes)).toEqual(["soppa"]);
  });
});
