import { describe, expect, it } from "vitest";
import { mockOffers } from "./mock";
import { cleanProductName, MAX_INGREDIENTS, offersToIngredients } from "./ingredients";
import type { OfferRow } from "./types";

const offer = (name: string): OfferRow => ({ ...mockOffers({ chain: "ica", store_id: "1" })[0], name });

describe("cleanProductName", () => {
  it.each([
    ["Rödkål Kl 1 2000 g", "rödkål"],
    ["Kycklingfilé 900g", "kycklingfilé"],
    ["Krossade tomater 3x400 g", "krossade tomater"],
    ["Mellanmjölk 1,5 l", "mellanmjölk"],
    ["Laxfilé (fryst), 4 st", "laxfilé fryst"],
    ["Broccoli", "broccoli"],
  ])("%s → %s", (raw, cleaned) => {
    expect(cleanProductName(raw)).toBe(cleaned);
  });
});

describe("offersToIngredients", () => {
  it("keeps offer order and drops duplicates and names that clean to nothing", () => {
    const offers = [offer("Laxfilé 400 g"), offer("Broccoli"), offer("Laxfilé 800 g"), offer("500 g")];

    expect(offersToIngredients(offers)).toEqual(["laxfilé", "broccoli"]);
  });

  it(`stops at ${MAX_INGREDIENTS}, the most the recipe API takes`, () => {
    const offers = Array.from({ length: 30 }, (_, n) => offer(`Vara ${String.fromCharCode(97 + (n % 26))}${n}`));

    expect(offersToIngredients(offers)).toHaveLength(MAX_INGREDIENTS);
  });
});
