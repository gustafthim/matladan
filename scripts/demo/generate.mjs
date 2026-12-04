// Builds public/demo-data.json, the fictional data behind the app's demo mode: made-up chains and stores,
// a full price list per store with the week's offers, and the demo's own recipes (recipes.mjs).
// Deterministic: the same inputs always give the same file. Run with `npm run demo-data`.
import { mkdirSync, writeFileSync } from "node:fs";
import { PRODUCTS } from "./products.mjs";
import { RECIPES } from "./recipes.mjs";

const OUT = new URL("../../public/demo-data.json", import.meta.url);

/** Fictional chains, so made-up prices can't be taken for a real chain's. */
const CHAINS = {
  torgboden: { label: "Torgboden", priceLevel: 1.0 },
  matkallan: { label: "Matkällan", priceLevel: 1.07 },
  hornboden: { label: "Hörnboden", priceLevel: 1.14 },
  prisbilla: { label: "Prisbilla", priceLevel: 0.93 },
};

/**
 * Chain, city, area, address, postcode and made-up but plausible coordinates in the city. A store's prices are
 * seeded by its place in this list, so new stores go at the end: the ones before keep their prices. The big
 * cities have stores of several chains a few kilometres apart, for the recipe's "billigare hos …" nearby.
 */
const PLACES = [
  ["torgboden", "Stockholm", "Södermalm", "Götgatan 41", "118 26", 59.315, 18.0727],
  ["matkallan", "Stockholm", "Vasastan", "Odengatan 70", "113 22", 59.3449, 18.0482],
  ["hornboden", "Göteborg", "Linné", "Linnégatan 18", "413 04", 57.6955, 11.952],
  ["prisbilla", "Göteborg", "Majorna", "Karl Johansgatan 52", "414 55", 57.6942, 11.9195],
  ["torgboden", "Malmö", "Möllevången", "Bergsgatan 33", "214 22", 55.593, 13.005],
  ["matkallan", "Uppsala", "Centrum", "Kungsgatan 47", "753 21", 59.861, 17.645],
  ["hornboden", "Uppsala", "Gottsunda", "Gottsundavägen 8", "752 63", 59.809, 17.624],
  ["prisbilla", "Linköping", "Centrum", "Ågatan 22", "582 22", 58.4105, 15.624],
  ["torgboden", "Örebro", "Väster", "Västra Nobelgatan 4", "702 10", 59.272, 15.205],
  ["matkallan", "Umeå", "Centrum", "Kungsgatan 60", "903 26", 63.8255, 20.263],
  ["hornboden", "Lund", "Centrum", "Bangatan 6", "222 21", 55.705, 13.188],
  ["prisbilla", "Västerås", "Centrum", "Stora Gatan 30", "722 12", 59.61, 16.545],
  ["prisbilla", "Stockholm", "Mariatorget", "Hornsgatan 54", "118 21", 59.317, 18.063],
  ["hornboden", "Stockholm", "Kungsholmen", "Fleminggatan 22", "112 26", 59.333, 18.035],
  ["matkallan", "Göteborg", "Vasastan", "Vasagatan 40", "411 37", 57.6985, 11.97],
  ["torgboden", "Göteborg", "Masthugget", "Första Långgatan 20", "413 27", 57.6993, 11.941],
  ["prisbilla", "Malmö", "Davidshall", "Davidshallsgatan 16", "211 45", 55.5975, 12.998],
  ["hornboden", "Malmö", "Södervärn", "Södra Förstadsgatan 110", "214 28", 55.587, 13.009],
  ["matkallan", "Malmö", "Rörsjöstaden", "Föreningsgatan 40", "211 52", 55.604, 13.013],
  ["torgboden", "Uppsala", "Rosendal", "Lilla Sällskapets väg 2", "752 67", 59.837, 17.635],
  ["prisbilla", "Uppsala", "Luthagen", "Sysslomansgatan 30", "753 11", 59.865, 17.626],
];

/**
 * Made-up brands per top category, so the recipe view can say which pack to look for. Each product gets one,
 * picked from its key, so every run gives the same brand.
 */
const BRANDS = {
  "Kött, chark & fågel": ["Gårdsgott", "Ängsgården", "Bygdens"],
  "Fisk & skaldjur": ["Havsbris", "Kustfångst"],
  "Mejeri, ost & ägg": ["Ängsmejeriet", "Fjällmjölk"],
  Vegetariskt: ["Gröna fältet"],
  "Frukt & grönt": ["Odlarna", "Solgläntan"],
  Fryst: ["Frostbiten"],
  Skafferi: ["Skafferiet", "Kryddboden", "Vardagsvaror"],
};

function brandOf(key, category) {
  const brands = BRANDS[category.split(">")[0].trim()] ?? ["Vardagsvaror"];
  const hash = [...key].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return brands[hash % brands.length];
}

/** Products on offer per store. */
const OFFERS_PER_STORE = 28;

/** Kitchen staples are never on offer in the demo: "Salt på rea" would only be noise. */
const NEVER_ON_OFFER = new Set(["salt", "svartpeppar", "olivolja", "rapsolja", "vetemjol"]);

/** mulberry32: a small seeded generator, so every run gives the same data. */
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Swedish shelf prices end in ,90 or whole kronor. */
const shelfPrice = (value) => (value >= 20 ? Math.round(value) - 0.1 : Math.round(value * 2) / 2 - 0.1);

function buildStores() {
  return PLACES.map(([chain, city, area, address, postcode, latitude, longitude], index) => ({
    chain,
    store_id: String(100 + index),
    name: `${CHAINS[chain].label} ${city} ${area}`,
    address,
    postcode,
    city,
    coordinates: { latitude, longitude },
    available: true,
    tier: "full",
    confirmed_at: null,
  }));
}

function buildPrices(store, seed) {
  const next = random(seed);
  const level = CHAINS[store.chain].priceLevel;
  const rows = PRODUCTS.map(([key, , , , , price]) => [key, shelfPrice(price * level * (0.94 + next() * 0.12))]);
  const onOffer = new Set(
    rows
      .filter(([key]) => !NEVER_ON_OFFER.has(key))
      .map(([key]) => [key, next()])
      .sort((a, b) => a[1] - b[1])
      .slice(0, OFFERS_PER_STORE)
      .map(([key]) => key),
  );

  return Object.fromEntries(
    rows.map(([key, price]) => {
      if (!onOffer.has(key)) return [key, { price }];
      const offerPrice = shelfPrice(price * (0.6 + next() * 0.22));
      const twoFor = next() < 0.25;
      return [
        key,
        {
          price,
          offer_price: offerPrice,
          offer_label: twoFor ? `2 för ${(offerPrice * 2).toFixed(2).replace(".", ",")}` : "Veckans pris",
          // As Primat's multi-buy fields: the price of one when buying two. One alone costs the usual price.
          ...(twoFor && { multi_count: 2, multi_price: offerPrice }),
          // Days left of the offer, counted from the day the app loads the file, so the data never goes stale.
          offer_days_left: 1 + Math.floor(next() * 9),
        },
      ];
    }),
  );
}

function buildRecipes() {
  const keys = new Set(PRODUCTS.map(([key]) => key));
  return RECIPES.map((recipe) => {
    for (const [key] of recipe.ingredients) {
      if (!keys.has(key)) throw new Error(`${recipe.id}: okänd produkt ${key}`);
    }
    return {
      ...recipe,
      ingredients: recipe.ingredients.map(([product, amount, text, group]) => ({
        product,
        amount,
        text,
        group: group ?? null,
      })),
    };
  });
}

const stores = buildStores();
const data = {
  attribution: "Påhittad demodata",
  chains: Object.fromEntries(Object.entries(CHAINS).map(([chain, { label }]) => [chain, label])),
  stores,
  products: PRODUCTS.map(([id, name, category, amount, unit]) => ({
    id,
    name,
    brand: brandOf(id, category),
    category,
    pack: { amount, unit },
  })),
  prices: Object.fromEntries(stores.map((store, index) => [`${store.chain}:${store.store_id}`, buildPrices(store, 7919 * (index + 1))])),
  recipes: buildRecipes(),
};

mkdirSync(new URL(".", OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(data)}\n`);
console.log(`Wrote ${OUT.pathname}: ${stores.length} stores, ${PRODUCTS.length} products, ${data.recipes.length} recipes.`);
