import type { SelectedStore } from "@/lib/stores/selection";
import { mockOffers } from "./mock";
import { fetchPrimatOffers } from "./primat";
import type { OfferRow } from "./types";

export type OfferLoader = (store: Pick<SelectedStore, "chain" | "store_id">) => Promise<OfferRow[]>;

/** Primat when a publishable key was set at build time, otherwise the made-up mock offers. */
export function getOfferLoader(apiKey = process.env.NEXT_PUBLIC_PRIMAT_KEY): OfferLoader {
  if (!apiKey) return async (store) => mockOffers(store);
  return (store) => fetchPrimatOffers(apiKey, store);
}
