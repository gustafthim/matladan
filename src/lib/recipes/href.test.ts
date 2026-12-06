import { describe, expect, it } from "vitest";
import { cookHref, lunchboxesHref, modeOf, recipeHref } from "./href";

describe("Matlådor's mode", () => {
  it("is Mina fynd for ?lage=fynd only", () => {
    expect(modeOf("fynd")).toBe("fynd");
    expect(modeOf(null)).toBe("offers");
    expect(modeOf("annat")).toBe("offers");
  });

  it("is in the address of Mina fynd, and in none of Veckans erbjudanden", () => {
    expect(lunchboxesHref("fynd")).toBe("/matlador/?lage=fynd");
    expect(lunchboxesHref("offers")).toBe("/matlador/");
    expect(lunchboxesHref()).toBe("/matlador/");
  });
});

describe("recipe addresses", () => {
  it("open the recipe in the drawer of the mode it was found in", () => {
    expect(recipeHref("r 1")).toBe("/matlador/?recept=r+1");
    expect(recipeHref("r1", "fynd")).toBe("/matlador/?lage=fynd&recept=r1");
  });

  it("open a basket recipe in Laga", () => {
    expect(cookHref("r1")).toBe("/matlador/laga/?recept=r1");
  });
});
