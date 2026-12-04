import { storeKey, type Store } from "./types";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** A store near the chosen one, and how far from it. */
export interface NearbyStore {
  store: Store;
  distanceKm: number;
}

const EARTH_RADIUS_KM = 6371;

/** The distance along the ground between two points (haversine): plenty exact within a city. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The stores within `radiusKm` of the chosen one, nearest first, at most `max`. The chosen store's position is
 * looked up in `stores` by its key, since the remembered selection keeps no coordinates; without one, or for
 * stores without one, there is nothing to measure and they are left out.
 */
export function nearbyStores(
  stores: readonly Store[],
  selected: Pick<Store, "chain" | "store_id">,
  { radiusKm = 5, max = 3 }: { radiusKm?: number; max?: number } = {},
): NearbyStore[] {
  const key = storeKey(selected);
  const here = coordinatesOf(stores.find((store) => storeKey(store) === key));
  if (!here) return [];

  return stores
    .flatMap((store) => {
      const there = coordinatesOf(store);
      if (!there || storeKey(store) === key) return [];
      return [{ store, distanceKm: distanceKm(here, there) }];
    })
    .filter(({ distanceKm }) => distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, max);
}

/**
 * The store's name without its city, when the city sits inside it ("Prisbilla Stockholm Mariatorget" reads
 * "Prisbilla Mariatorget"): a store near the chosen one is in the same city, so the city only takes room.
 * A name that ends in its city ("ICA Kvantum Uppsala") keeps it, or it would say nothing of where.
 */
export function nameWithoutCity(store: Pick<Store, "name" | "city">): string {
  if (!store.city) return store.name;
  return store.name.replace(` ${store.city} `, " ");
}

/** "0,6 km", "3,2 km": one decimal, the Swedish way. */
export function distanceText(km: number): string {
  return `${km.toLocaleString("sv-SE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}

function coordinatesOf(store: Store | undefined): Coordinates | null {
  const { latitude, longitude } = store?.coordinates ?? {};
  return typeof latitude === "number" && typeof longitude === "number" ? { latitude, longitude } : null;
}
