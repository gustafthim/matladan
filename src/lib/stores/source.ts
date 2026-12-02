import { MOCK_STORES } from "./mock";
import { fetchPrimatStores } from "./primat";
import type { Store } from "./types";

export interface StoreSource {
  kind: "primat" | "mock";
  load: () => Promise<Store[]>;
}

/**
 * Primat when a publishable key (primat_pk_, origin-locked, browser-safe) was set at build time,
 * otherwise the made-up mock stores. Next inlines NEXT_PUBLIC_ variables into the bundle at build.
 */
export function getStoreSource(apiKey = process.env.NEXT_PUBLIC_PRIMAT_KEY): StoreSource {
  if (!apiKey) return { kind: "mock", load: async () => MOCK_STORES };
  return { kind: "primat", load: () => fetchPrimatStores(apiKey) };
}
