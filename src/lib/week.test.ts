import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadDemoData, type DemoData } from "@/lib/demo/data";
import { loadedWeek, loadWeek } from "./week";

const data = JSON.parse(readFileSync(new URL("../../public/demo-data.json", import.meta.url), "utf8")) as DemoData;
const store = data.stores[0];

describe("loadedWeek", () => {
  // The list's first render reads it: React runs the list's effects only after the transition into it, so a week
  // that waited for them slid in as a skeleton and swapped to the cards mid-slide.
  it("has the demo week at once, once the store picker has loaded the demo data", async () => {
    expect(loadedWeek(store, true)).toBeUndefined();
    await loadDemoData(() => Promise.resolve(Response.json(data)));

    const week = loadedWeek(store, true);
    expect(week?.recipes.length).toBeGreaterThan(0);
    // The same week the view's load then finds: no second one, no second render.
    expect(await loadWeek(store, true)).toBe(week);
  });

  it("never makes a week from the demo data outside demo mode", () => {
    expect(loadedWeek(store, false)).toBeUndefined();
  });
});
