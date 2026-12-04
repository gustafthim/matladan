import { describe, expect, it } from "vitest";
import { mockOffers } from "./mock";
import { cleanProductName, offersToPantry } from "./ingredients";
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
    // Seen in Primat's offers for Maxi ICA Stormarknad Växjö, 2026-12-03: the brand follows the pack size.
    ["Falukorv Klassikern 800g Scan", "falukorv"],
    ["Kycklingklubbor Fryst 1kg Guldfågeln", "kycklingklubbor"],
    ["Kotlett Färsk benfri i bit ca 600g Smålandskött", "kotlett"],
    ["Crème fraiche 32% 5dl Arla Köket®", "crème fraiche"],
    ["Smör Normalsaltat 82% Laktosfritt 500g Svenskt Smör från Arla", "smör laktosfritt"],
    ["Wienerkorv 15-pack 66% Kötthalt 750g Lithells", "wienerkorv"],
    ["Stekfläsk rimmat och skivat 375g Tulip", "stekfläsk"],
    ["Västerbottensost® 450g 33%", "västerbottensost"],
    ["Salladslök ca 125g Klass 1", "salladslök"],
    // "Färsk" (fresh) goes as a state, "färs" (mince) stays: the owner saw this lövbiff by "500 g nötfärs" at ICA.
    ["Lövbiff Färsk ca 500g Hacksta Köttdisk", "lövbiff"],
    ["Nötfärs 12% 500g", "nötfärs"],
    ["Färs av nöt", "färs av nöt"],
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

  it("leaves out food a lunchbox isn't cooked from, by the level below the top", () => {
    const offers = [
      offer("Leverpastej Bredbar 200g Lönneberga", "Kött, Chark & Fågel > Pålägg > Pastej & paté > Pastej"),
      offer("Fryspåsar 3l 40-p ICA", "Skafferi > Mjöl & Bakning > Påsar, Folie & Bakplåtspapper > Plastpåsar"),
      offer("Cheerios Honey 375g Nestle", "Skafferi > Flingor, müsli & gryner > Frukostflingor"),
      offer("Yoghurt Banan 0,1% 1000g Valio", "Mejeri & Ost > Yoghurt > Smaksatt yoghurt"),
      offer("Oxpytt Fryst 1,5kg Findus", "Fryst > Fryst färdigmat > Fryst pytt i panna"),
      offer("Konserveringsglas 0,5l Bormioli", "Jul > Jul i hemmet > Julköket"),
      offer("Präst® ost 17% ca 720g Arla Ko®", "Mejeri & Ost > Ost > Påläggsost > Präst & svecia"),
      offer("Falukorv Klassikern 800g Scan", "Kött, Chark & Fågel > Korv > Falukorv"),
    ];

    expect(offersToIngredients(offers)).toEqual(["falukorv", "präst ost"]);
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

  it("keeps every food on offer, past what one recipe search takes", () => {
    const letter = (n: number) => String.fromCharCode(97 + n);
    const offers = Array.from({ length: 30 }, (_, n) => offer(`Vara ${letter(n % 26)}${letter(Math.floor(n / 26))}`));

    expect(offersToIngredients(offers)).toHaveLength(30);
  });
});
