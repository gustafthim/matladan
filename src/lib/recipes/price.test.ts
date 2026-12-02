import { describe, expect, it } from "vitest";
import { kronor } from "./price";

describe("kronor", () => {
  it("rounds to whole kronor", () => {
    expect(kronor(27.4)).toBe("≈ 27 kr");
    expect(kronor(27.5)).toBe("≈ 28 kr");
  });

  it("calls a pinch under a krona that, not 0 kr", () => {
    expect(kronor(0.3)).toBe("< 1 kr");
  });
});
