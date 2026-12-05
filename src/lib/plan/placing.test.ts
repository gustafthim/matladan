import { describe, expect, it } from "vitest";
import { assignSlot, EMPTY_PLAN, remaining, setPortions, type Plan } from "./plan";
import { dropped, MAX_EDGES, placedTotal, stackEdges, stillChosen } from "./placing";

/** Two lunchboxes of soup and one of pasta, the soup on Monday's lunch. */
function week(): Plan {
  const basket = setPortions(setPortions(EMPTY_PLAN, "soppa", 2), "pasta", 1);
  return assignSlot(basket, "mon-lunch", "soppa");
}

describe("stackEdges", () => {
  it("shows an edge per lunchbox under the top one, up to the most", () => {
    expect([0, 1, 2, 3, 4, 14].map(stackEdges)).toEqual([0, 0, 1, 2, MAX_EDGES, MAX_EDGES]);
  });
});

describe("placedTotal", () => {
  it("counts the lunchboxes on a day, of every recipe", () => {
    expect(placedTotal(week())).toBe(1);
    expect(placedTotal(assignSlot(week(), "tue-dinner", "pasta"))).toBe(2);
  });
});

describe("stillChosen", () => {
  it("keeps the stack while it has lunchboxes left, and lets go of an empty one", () => {
    expect(stillChosen(week(), "soppa")).toBe("soppa");
    expect(stillChosen(assignSlot(week(), "mon-dinner", "soppa"), "soppa")).toBeNull();
    expect(stillChosen(week(), null)).toBeNull();
  });
});

describe("dropped", () => {
  it("puts a lunchbox from its stack on an empty slot", () => {
    const next = dropped(week(), { recipeId: "pasta", from: null }, { slot: "tue-lunch" });
    expect(next.slots["tue-lunch"]).toBe("pasta");
    expect(remaining(next, "pasta")).toBe(0);
  });

  it("replaces the lunchbox on a filled slot, which goes back to its stack", () => {
    const next = dropped(week(), { recipeId: "pasta", from: null }, { slot: "mon-lunch" });
    expect(next.slots["mon-lunch"]).toBe("pasta");
    expect(remaining(next, "soppa")).toBe(2);
  });

  it("leaves the week as it was when the stack is empty", () => {
    const full = assignSlot(week(), "tue-lunch", "pasta");
    expect(dropped(full, { recipeId: "pasta", from: null }, { slot: "wed-lunch" })).toBe(full);
  });

  it("takes a lunchbox off its day when it is dragged back to the stacks", () => {
    const next = dropped(week(), { recipeId: "soppa", from: "mon-lunch" }, "stacks");
    expect(next.slots["mon-lunch"]).toBeUndefined();
    expect(remaining(next, "soppa")).toBe(2);
  });

  it("changes nothing for a drop nowhere, a stack dropped on the stacks, or a slot dropped on a slot", () => {
    const plan = week();
    expect(dropped(plan, { recipeId: "pasta", from: null }, null)).toBe(plan);
    expect(dropped(plan, { recipeId: "pasta", from: null }, "stacks")).toBe(plan);
    expect(dropped(plan, { recipeId: "soppa", from: "mon-lunch" }, { slot: "tue-lunch" })).toBe(plan);
  });
});
