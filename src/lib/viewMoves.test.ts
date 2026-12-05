import { describe, expect, it } from "vitest";
import { tabMove, viewPart, VIEW_PARTS } from "./viewMoves";

describe("tabMove", () => {
  it("slides towards a tab to the right", () => {
    expect(tabMove(0, 2)).toBe("nav-tab-next");
  });

  it("slides towards a tab to the left", () => {
    expect(tabMove(3, 1)).toBe("nav-tab-prev");
  });

  it("backs out of a view that is no tab", () => {
    expect(tabMove(-1, 2)).toBe("nav-back");
  });
});

describe("viewPart", () => {
  it("marks an element with its part's name", () => {
    expect(viewPart("vecka-heading")).toEqual({ "data-view-part": "vecka-heading" });
  });

  it("names every part once, so no two layers of a view share a name", () => {
    const parts = Object.values(VIEW_PARTS).flat();
    expect(new Set(parts).size).toBe(parts.length);
  });
});
