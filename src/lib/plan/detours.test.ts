import { describe, expect, it } from "vitest";
import type { Neighbour } from "@/lib/offers/nearby";
import type { Store } from "@/lib/stores/types";
import {
  addStore,
  detourState,
  detourStorageKey,
  dismiss,
  extraStores,
  parseDetours,
  removeStore,
  type Detours,
} from "./detours";
import { isoWeek } from "./plan";

const WEEK = "2026-W49";
const NONE: Detours = { week: WEEK, stores: [], dismissed: [] };

const store = (chain: string, store_id: string): Store => ({
  chain,
  store_id,
  name: `${chain} ${store_id}`,
  address: null,
  postcode: null,
  city: "Stockholm",
  coordinates: { latitude: null, longitude: null },
  available: true,
  tier: "full",
  confirmed_at: null,
});

const PRISBILLA = store("prisbilla", "112");
const TORGBODEN = store("torgboden", "100");
const HORNBODEN = store("hornboden", "113");

/** What a reload reads: the detours as stored, then parsed again. */
const reload = (detours: Detours, week = WEEK) => parseDetours(JSON.stringify(detours), week);

describe("isoWeek", () => {
  it("numbers the week by its Thursday, Monday first", () => {
    expect(isoWeek(new Date(2026, 11, 4))).toBe("2026-W49");
    // A Sunday is the end of its week, a Monday the start of the next.
    expect(isoWeek(new Date(2026, 11, 6))).toBe("2026-W49");
    expect(isoWeek(new Date(2026, 11, 7))).toBe("2026-W50");
  });

  it("gives the last days of December to next year's week 1, and the first days of January to last year's", () => {
    expect(isoWeek(new Date(2025, 11, 29))).toBe("2026-W01");
    expect(isoWeek(new Date(2027, 0, 1))).toBe("2026-W53");
    expect(isoWeek(new Date(2027, 0, 4))).toBe("2027-W01");
  });
});

describe("detours", () => {
  it("are kept per store and mode", () => {
    expect(detourStorageKey(TORGBODEN, true)).toBe("matladan:detours:v1:demo:torgboden:100");
    expect(detourStorageKey(TORGBODEN, false)).toBe("matladan:detours:v1:live:torgboden:100");
    expect(detourStorageKey(PRISBILLA, true)).not.toBe(detourStorageKey(TORGBODEN, true));
  });

  it("hold for the week they were made in only", () => {
    const chosen = addStore(NONE, PRISBILLA);
    expect(reload(chosen).stores).toEqual(["prisbilla:112"]);
    expect(reload(chosen, "2026-W50")).toEqual({ ...NONE, week: "2026-W50" });
  });

  it("read nothing from what isn't stored or can't be read", () => {
    expect(parseDetours(null, WEEK)).toEqual(NONE);
    expect(parseDetours("{", WEEK)).toEqual(NONE);
    expect(parseDetours(JSON.stringify({ week: WEEK, stores: [1, "a:1"], dismissed: "x" }), WEEK)).toEqual({
      ...NONE,
      stores: ["a:1"],
    });
  });

  it("take an extra store once, at most two, and give it back with Ångra", () => {
    const one = addStore(NONE, PRISBILLA);
    expect(addStore(one, PRISBILLA)).toBe(one);
    const two = addStore(one, HORNBODEN);
    expect(two.stores).toEqual(["prisbilla:112", "hornboden:113"]);
    expect(addStore(two, TORGBODEN)).toBe(two);
    expect(removeStore(two, PRISBILLA).stores).toEqual(["hornboden:113"]);
    expect(reload(removeStore(one, PRISBILLA))).toEqual(NONE);
  });

  it("put a suggestion off for the recipe and the store only", () => {
    const later = reload(dismiss(NONE, "laxpasta", PRISBILLA));
    expect(detourState(later, "laxpasta", PRISBILLA)).toBeNull();
    expect(detourState(later, "laxpasta", HORNBODEN)).toBe("suggest");
    expect(detourState(later, "burrito", PRISBILLA)).toBe("suggest");
    expect(dismiss(later, "laxpasta", PRISBILLA)).toBe(later);
    // Next week it is suggested again.
    expect(detourState(reload(later, "2026-W50"), "laxpasta", PRISBILLA)).toBe("suggest");
  });

  it("show the confirmation for an extra store, and no new suggestion once the week has two", () => {
    const one = addStore(NONE, PRISBILLA);
    expect(detourState(one, "laxpasta", PRISBILLA)).toBe("chosen");
    expect(detourState(one, "laxpasta", HORNBODEN)).toBe("suggest");
    const two = addStore(one, HORNBODEN);
    expect(detourState(two, "laxpasta", TORGBODEN)).toBeNull();
    expect(detourState(two, "laxpasta", HORNBODEN)).toBe("chosen");
  });

  it("find the extra stores among the stores near, nearest first", () => {
    const near = (place: Store, distanceKm: number): Neighbour => ({ store: place, distanceKm, recipes: new Map() });
    const neighbours = [near(HORNBODEN, 1.5), near(PRISBILLA, 3.2), near(TORGBODEN, 3.6)];
    const chosen = addStore(addStore(NONE, TORGBODEN), HORNBODEN);
    expect(extraStores(neighbours, chosen).map(({ store }) => store.chain)).toEqual(["hornboden", "torgboden"]);
    // A store no longer near is no extra store.
    expect(extraStores(neighbours.slice(0, 1), addStore(NONE, PRISBILLA))).toEqual([]);
  });
});
