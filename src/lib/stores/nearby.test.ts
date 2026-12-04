import { describe, expect, it } from "vitest";
import { distanceKm, distanceText, nameWithoutCity, nearbyStores } from "./nearby";
import type { Store } from "./types";

function store(store_id: string, latitude: number | null, longitude: number | null, chain = "torgboden"): Store {
  return {
    chain,
    store_id,
    name: `Butik ${store_id}`,
    address: null,
    postcode: null,
    city: "Stockholm",
    coordinates: { latitude, longitude },
    available: true,
    tier: "full",
    confirmed_at: null,
  };
}

describe("distanceKm", () => {
  it("measures a degree of longitude on the equator", () => {
    expect(distanceKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 })).toBeCloseTo(111.19, 1);
  });

  it("measures Stockholm C to Göteborg C as the crow flies", () => {
    const stockholm = { latitude: 59.3303, longitude: 18.0586 };
    const goteborg = { latitude: 57.7089, longitude: 11.9746 };
    expect(distanceKm(stockholm, goteborg)).toBeCloseTo(396.4, 0);
    expect(distanceKm(goteborg, stockholm)).toBeCloseTo(distanceKm(stockholm, goteborg), 9);
  });

  it("is zero to the same place", () => {
    expect(distanceKm({ latitude: 59.3, longitude: 18 }, { latitude: 59.3, longitude: 18 })).toBe(0);
  });
});

describe("nearbyStores", () => {
  // Along a meridian a hundredth of a degree is about 1.11 km.
  const here = store("1", 59.3, 18);
  const stores = [
    store("4", 59.33, 18),
    here,
    store("2", 59.31, 18, "prisbilla"),
    store("6", 59.36, 18),
    store("3", 59.32, 18),
    store("5", null, null),
    store("7", 59.304, 18),
  ];

  it("lists the stores within the radius, nearest first, with how far", () => {
    const near = nearbyStores(stores, here, { radiusKm: 5, max: 10 });
    expect(near.map(({ store }) => store.store_id)).toEqual(["7", "2", "3", "4"]);
    expect(near[1].distanceKm).toBeCloseTo(1.11, 2);
  });

  it("stops at the cap", () => {
    expect(nearbyStores(stores, here, { max: 2 }).map(({ store }) => store.store_id)).toEqual(["7", "2"]);
  });

  it("takes 5 km and three stores by default", () => {
    expect(nearbyStores(stores, here).map(({ store }) => store.store_id)).toEqual(["7", "2", "3"]);
  });

  it("leaves out the chosen store and stores without coordinates", () => {
    const ids = nearbyStores(stores, here, { radiusKm: 100, max: 10 }).map(({ store }) => store.store_id);
    expect(ids).not.toContain("1");
    expect(ids).not.toContain("5");
  });

  it("tells the chosen store from another chain's with the same id", () => {
    const twin = store("1", 59.301, 18, "prisbilla");
    expect(nearbyStores([here, twin], here).map(({ store }) => store)).toEqual([twin]);
  });

  it("finds the chosen store's position by its key, as the remembered selection has none", () => {
    expect(nearbyStores(stores, { chain: "torgboden", store_id: "1" })).toHaveLength(3);
  });

  it("has nothing near a store it doesn't know or that has no coordinates", () => {
    expect(nearbyStores(stores, { chain: "torgboden", store_id: "99" })).toEqual([]);
    expect(nearbyStores(stores, { chain: "torgboden", store_id: "5" })).toEqual([]);
  });
});

describe("nameWithoutCity", () => {
  it("drops the city from the middle of the name", () => {
    expect(nameWithoutCity({ name: "Prisbilla Stockholm Mariatorget", city: "Stockholm" })).toBe("Prisbilla Mariatorget");
  });

  it("keeps a city that ends the name, and a name without a city", () => {
    expect(nameWithoutCity({ name: "ICA Kvantum Uppsala", city: "Uppsala" })).toBe("ICA Kvantum Uppsala");
    expect(nameWithoutCity({ name: "Coop Forum", city: null })).toBe("Coop Forum");
  });
});

describe("distanceText", () => {
  it("writes one decimal with a comma", () => {
    expect(distanceText(0.59)).toBe("0,6 km");
    expect(distanceText(3)).toBe("3,0 km");
  });
});
