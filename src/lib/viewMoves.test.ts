import { describe, expect, it } from "vitest";
import { tabMove } from "./viewMoves";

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
