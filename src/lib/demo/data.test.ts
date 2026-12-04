import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { nearbySavings } from "@/lib/offers/nearby";
import { nearbyStores } from "@/lib/stores/nearby";
import type { DemoData } from "./data";
import { demoRecipes, demoWeek } from "./week";

// The file scripts/demo/generate.mjs writes, as the app loads it.
const data = JSON.parse(readFileSync(new URL("../../../public/demo-data.json", import.meta.url), "utf8")) as DemoData;

/**
 * The first twelve stores' price lists, hashed (SHA-256 of their JSON, first 16 hex digits) from the file as it
 * was before the stores got coordinates and neighbours: adding stores must not change what the old ones cost.
 */
const OLD_PRICES: Record<string, string> = {
  "torgboden:100": "cd746b23151f30a0",
  "matkallan:101": "83c4cc01483303bd",
  "hornboden:102": "6cd9f7e2bef8757b",
  "prisbilla:103": "d4e9083661fa14d6",
  "torgboden:104": "9d7b058658d00feb",
  "matkallan:105": "9e6668be09a51774",
  "hornboden:106": "a135603886b6db62",
  "prisbilla:107": "c751a75765e9e19a",
  "torgboden:108": "3efdba3b60735169",
  "matkallan:109": "f3301ec53bd56219",
  "hornboden:110": "d2960fdf67edb138",
  "prisbilla:111": "bc54a118eacf00d8",
};

const BIG_CITIES = ["Stockholm", "Göteborg", "Malmö", "Uppsala"];

describe("the demo data", () => {
  it("gives every store coordinates", () => {
    for (const store of data.stores) {
      expect(store.coordinates.latitude, store.name).toEqual(expect.any(Number));
      expect(store.coordinates.longitude, store.name).toEqual(expect.any(Number));
    }
  });

  it("has 3–4 stores of different chains in each big city, each with a neighbour within 5 km", () => {
    for (const city of BIG_CITIES) {
      const stores = data.stores.filter((store) => store.city === city);
      expect(stores.length, city).toBeGreaterThanOrEqual(3);
      expect(stores.length, city).toBeLessThanOrEqual(4);
      expect(new Set(stores.map((store) => store.chain)).size, city).toBe(stores.length);
      for (const store of stores) expect(nearbyStores(data.stores, store).length, store.name).toBeGreaterThan(0);
    }
  });

  it("keeps the old stores' prices", () => {
    for (const [key, hash] of Object.entries(OLD_PRICES)) {
      const digest = createHash("sha256").update(JSON.stringify(data.prices[key])).digest("hex").slice(0, 16);
      expect(digest, key).toBe(hash);
    }
  });

  it("has stores near Vasastan that are cheaper, on offer and on the shelf", () => {
    // tests/e2e/nearby.spec.ts shows both in the recipe drawer.
    const here = data.stores.find((store) => store.name === "Matkällan Stockholm Vasastan")!;
    const neighbours = nearbyStores(data.stores, here).map((near) => ({
      ...near,
      recipes: new Map(demoRecipes(data, near.store).map((recipe) => [recipe.id, recipe])),
    }));
    const lines = demoWeek(data, here)
      .recipes.map((recipe) => nearbySavings(recipe, neighbours))
      .filter((saving) => saving?.summarize)
      .flatMap((saving) => saving!.lines.filter((line) => line !== null));
    expect(lines.some((line) => line.onOffer)).toBe(true);
    expect(lines.some((line) => !line.onOffer)).toBe(true);
  });
});
