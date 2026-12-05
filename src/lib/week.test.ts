import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadDemoData, type DemoData } from "@/lib/demo/data";
import { loadedWeek, loadPantry, loadWeek } from "./week";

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

describe("loadPantry", () => {
  afterEach(() => vi.unstubAllGlobals());

  // Mina fynd needs the offers only: searching the whole week's recipes would cost Tiny Plates calls.
  it("loads only the offers when the page load has no week, and asks for no recipes", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchFn);

    const pantry = await loadPantry({ chain: "willys", store_id: "egna-1" });

    expect([...pantry.keys()]).toContain("kycklingfilé");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("is the week's own pantry when the page load has the week", async () => {
    await loadDemoData(() => Promise.resolve(Response.json(data)));

    expect(await loadPantry(store, true)).toBe(loadedWeek(store, true)?.pantry);
  });
});
