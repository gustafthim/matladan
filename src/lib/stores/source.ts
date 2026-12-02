import { API_URL, PRIMAT_ENABLED } from "@/lib/api";
import { MOCK_STORES } from "./mock";
import { fetchPrimatStores } from "./primat";
import type { Store } from "./types";

export interface StoreSource {
  kind: "primat" | "mock";
  load: () => Promise<Store[]>;
}

/** Primat through Matlådan's API when the deploy configured it, otherwise the made-up mock stores. */
export function getStoreSource(enabled = PRIMAT_ENABLED, apiUrl = API_URL): StoreSource {
  if (!enabled || !apiUrl) return { kind: "mock", load: async () => MOCK_STORES };
  return { kind: "primat", load: () => fetchPrimatStores(apiUrl) };
}
