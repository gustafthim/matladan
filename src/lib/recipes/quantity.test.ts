import { describe, expect, it } from "vitest";
import { parseQuantity, scaleLine, scaleParts, servingsCount, toBaseUnit } from "./quantity";

describe("servingsCount", () => {
  it.each([
    ["4 portioner", 4],
    ["4–6 portioner", 4],
    ["2", 2],
    ["1 limpa", 1],
    ["Fyra", null],
    [null, null],
  ])("%s → %s", (servings, count) => {
    expect(servingsCount(servings)).toBe(count);
  });
});

describe("parseQuantity", () => {
  it("reads the amount, a range and the unit, singular or plural", () => {
    expect(parseQuantity("500 g nötfärs")).toEqual({ value: 500, max: null, unit: "g", rest: " nötfärs" });
    expect(parseQuantity("2½ dl mellanmjölk")).toMatchObject({ value: 2.5, unit: "dl" });
    expect(parseQuantity("1 1/2 msk honung")).toMatchObject({ value: 1.5, unit: "msk" });
    expect(parseQuantity("½ rödlök")).toMatchObject({ value: 0.5, unit: null, rest: " rödlök" });
    expect(parseQuantity("2–3 klyftor vitlök")).toMatchObject({ value: 2, max: 3, unit: "klyfta", rest: " vitlök" });
    expect(parseQuantity("1,5 kg potatis")).toMatchObject({ value: 1.5, unit: "kg" });
  });

  it("finds none in a line without an amount", () => {
    expect(parseQuantity("salt")).toBeNull();
    expect(parseQuantity("chili")).toBeNull();
  });
});

describe("scaleLine", () => {
  it.each([
    // 14 lunchboxes from a recipe for 4.
    ["500 g nötfärs", 3.5, "1 750 g nötfärs"],
    ["400 g kycklingfilé", 3.5, "1 400 g kycklingfilé"],
    ["3 dl röda linser", 3.5, "10½ dl röda linser"],
    ["1 burk krossade tomater (400 g)", 3.5, "3½ burkar krossade tomater (400 g)"],
    ["2 klyftor vitlök", 0.5, "1 klyfta vitlök"],
    ["1 gul lök", 2, "2 gula lökar"],
    ["½ rödlök", 4, "2 rödlökar"],
    ["2 morötter", 0.5, "1 morot"],
    ["1 tsk spiskummin", 3.5, "3½ tsk spiskummin"],
    ["2–3 klyftor vitlök", 2, "4–6 klyftor vitlök"],
    ["1 kg potatis", 1.5, "1,5 kg potatis"],
    ["5 potatisar (ca 500 g)", 3.5, "18 potatisar (ca 1 750 g)"],
    ["½ paket bacon (70 g)", 2, "1 paket bacon (70 g)"],
    ["salt", 3.5, "salt"],
  ])("%s × %s → %s", (text, factor, scaled) => {
    expect(scaleLine(text, factor).replace(/\s/g, " ")).toBe(scaled);
  });

  it("leaves the line as it is at the recipe's own size", () => {
    expect(scaleLine("1 ½ dl grädde", 1)).toBe("1 ½ dl grädde");
  });
});

describe("scaleParts", () => {
  it("sets the amount and its unit apart from the food", () => {
    expect(scaleParts("500 g nötfärs", 2)).toEqual({ amount: "1\u00a0000 g", rest: " nötfärs" });
    expect(scaleParts("1 ½ dl grädde", 1)).toEqual({ amount: "1 ½ dl", rest: " grädde" });
    expect(scaleParts("salt", 2)).toEqual({ amount: null, rest: "salt" });
  });
});

describe("toBaseUnit", () => {
  it("adds up weights and volumes in grams and millilitres", () => {
    expect(toBaseUnit({ value: 1.5, unit: "kg" })).toEqual({ amount: 1500, unit: "g" });
    expect(toBaseUnit({ value: 2, unit: "dl" })).toEqual({ amount: 200, unit: "ml" });
    expect(toBaseUnit({ value: 1, unit: "msk" })).toEqual({ amount: 15, unit: "ml" });
    expect(toBaseUnit({ value: 2, unit: null })).toEqual({ amount: 2, unit: "st" });
    expect(toBaseUnit({ value: 1, unit: "burk" })).toEqual({ amount: 1, unit: "burk" });
  });
});
