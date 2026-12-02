import { describe, expect, it } from "vitest";
import { mockOffers } from "./mock";
import { cleanProductName, MAX_INGREDIENTS, offersToPantry } from "./ingredients";
import type { OfferRow } from "./types";

const offer = (name: string, category = "Skafferi > Konserver", until: string | null = null): OfferRow => ({
  ...mockOffers({ chain: "ica", store_id: "1" })[0],
  name,
  category,
  offer_valid_until: until,
});

const NOW = new Date("2026-12-02T12:00:00Z");
const offersToIngredients = (offers: OfferRow[]) => [...offersToPantry(offers, NOW).keys()];

describe("cleanProductName", () => {
  it.each([
    ["Rödkål Kl 1 2000 g", "rödkål"],
    ["Kycklingfilé 900g", "kycklingfilé"],
    ["Krossade tomater 3x400 g", "krossade tomater"],
    ["Mellanmjölk 1,5 l", "mellanmjölk"],
    ["Laxfilé (fryst), 4 st", "laxfilé"],
    ["Broccoli", "broccoli"],
    // Seen in Primat's offers for Willys Uppsala Kungsgatan, 2026-12-02.
    ["Oxjärpar Gräddsås Fryst/1 port", "oxjärpar gräddsås"],
    ["Kålrot Hel Sverige Klass 1", "kålrot"],
    ["Ris 100% Basmati", "ris basmati"],
  ])("%s → %s", (raw, cleaned) => {
    expect(cleanProductName(raw)).toBe(cleaned);
  });
});

describe("offersToPantry", () => {
  it("drops duplicates and names that clean to nothing", () => {
    const offers = [offer("Laxfilé 400 g"), offer("Broccoli"), offer("Laxfilé 800 g"), offer("500 g")];

    expect(offersToIngredients(offers)).toEqual(["laxfilé", "broccoli"]);
  });

  it("keeps every offer behind a name, as the proof of the discount", () => {
    const small = offer("Laxfilé 400 g");
    const large = offer("Laxfilé 800 g");

    expect(offersToPantry([small, offer("Broccoli"), large], NOW).get("laxfilé")).toEqual([small, large]);
  });

  it("leaves out offers whose last day has passed", () => {
    const offers = [
      offer("Kikärtor", undefined, "2026-12-01T22:59:59Z"),
      offer("Linser", undefined, "2026-12-02T22:59:59Z"),
      offer("Bönor"),
    ];

    expect(offersToIngredients(offers)).toEqual(["linser", "bönor"]);
  });

  it("leaves out what isn't food to cook with, whatever the chain calls it", () => {
    const offers = [
      offer("Spring Rain Shower Cream Duschkräm", "Hälsa & Skönhet > Kroppsvård > Duschtvål"),
      offer("Kattmat", "Djurmat & Tillbehör"),
      offer("Läsk", "Dryck > Läsk"),
      offer("Chokladkaka", "Glass, Godis & Snacks > Choklad"),
      offer("Oxjärpar", "Kyld färdigmat"),
      offer("Kikärtor", "Skafferiet > Konserver"),
    ];

    expect(offersToIngredients(offers)).toEqual(["kikärtor"]);
  });

  it("puts protein first, then vegetables, dairy, the pantry and other food", () => {
    const offers = [
      offer("Julskinka", "Jul"),
      offer("Pasta penne", "Skafferi > Pasta"),
      offer("Fetaost", "Mejeri, ost & ägg > Ost"),
      offer("Broccoli", "Frukt & grönt > Grönsaker"),
      offer("Laxfilé", "Fisk & Skaldjur > Fisk"),
      offer("Kycklingfilé", "Kött, Chark & Fågel > Kyckling"),
    ];

    expect(offersToIngredients(offers)).toEqual([
      "laxfilé",
      "kycklingfilé",
      "broccoli",
      "fetaost",
      "pasta penne",
      "julskinka",
    ]);
  });

  it(`stops at ${MAX_INGREDIENTS}, the most the recipe API takes`, () => {
    const offers = Array.from({ length: 30 }, (_, n) => offer(`Vara ${String.fromCharCode(97 + (n % 26)).repeat(2)}`));

    expect(offersToIngredients(offers)).toHaveLength(MAX_INGREDIENTS);
  });
});
