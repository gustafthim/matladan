import { API_URL, PRIMAT_ENABLED } from "@/lib/api";
import type { SelectedStore } from "@/lib/stores/selection";
import { mockOffers } from "./mock";
import { fetchPrimatOffers } from "./primat";
import type { OfferRow } from "./types";

export type OfferLoader = (store: Pick<SelectedStore, "chain" | "store_id">) => Promise<OfferRow[]>;

/** Primat through Matlådan's API when the deploy configured it, otherwise the made-up mock offers. */
export function getOfferLoader(enabled = PRIMAT_ENABLED, apiUrl = API_URL): OfferLoader {
  if (!enabled || !apiUrl) return async (store) => mockOffers(store);
  return (store) => fetchPrimatOffers(apiUrl, store);
}
