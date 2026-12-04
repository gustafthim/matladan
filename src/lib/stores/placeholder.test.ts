import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { DemoData } from "@/lib/demo/data";
import { MOCK_STORES } from "./mock";
import { DEMO_STORE_HINT, STORE_HINT } from "./placeholder";
import { searchStores } from "./search";
import { chainLabel, type Store } from "./types";

const demo = JSON.parse(readFileSync(new URL("../../../public/demo-data.json", import.meta.url), "utf8")) as DemoData;

const cases: Array<[string, typeof STORE_HINT, Store[]]> = [
  ["the real hint, on the stores served without Primat", STORE_HINT, MOCK_STORES],
  ["the demo hint, on the demo's stores", DEMO_STORE_HINT, demo.stores],
];

describe.each(cases)("%s", (_, hint, stores) => {
  const cities = new Set(stores.map((store) => store.city));
  const chains = new Set(stores.map((store) => chainLabel(store.chain)));

  it("finds stores for every example and for the static placeholder's words", () => {
    for (const example of [...hint.examples, ...hint.resting.split(" eller ")]) {
      expect(searchStores(stores, example), example).not.toEqual([]);
    }
  });

  it("names a city and a chain by turns", () => {
    hint.examples.forEach((example, index) => {
      expect(index % 2 === 0 ? cities : chains, example).toContain(example);
    });
  });

  it("keeps the 't.ex. ' prefix", () => {
    expect(hint.prefix).toBe("t.ex. ");
  });
});
