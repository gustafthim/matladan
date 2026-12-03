import { chainLabel } from "@/lib/stores/types";
import type { OfferRow } from "./types";

/** Where to see an offer at its chain: the chain's name and a link to its own product search. */
export interface OfferLink {
  chain: string;
  href: string;
}

/**
 * Each chain's product search for a term. Primat's rows carry no product URL, so the link searches the
 * chain's own site for the offer's name, which is the chain's own product name. ICA's search is per store,
 * and Primat's ICA store id is the one ICA's online shop uses.
 */
const SEARCHES: Record<string, (term: string, storeId: string) => string | null> = {
  ica: (term, storeId) =>
    /^\d+$/.test(storeId) ? `https://handlaprivatkund.ica.se/stores/${storeId}/search?q=${term}` : null,
  coop: (term) => `https://www.coop.se/handla/sok/?q=${term}`,
  willys: (term) => `https://www.willys.se/sok?q=${term}`,
  hemkop: (term) => `https://www.hemkop.se/sok?q=${term}`,
  lidl: (term) => `https://www.lidl.se/q/search?q=${term}`,
  citygross: (term) => `https://www.citygross.se/sok?Q=${term}`,
};

/** The offer's product at its chain's site; null for a chain without a known search (the demo's made-up ones). */
export function offerLink(offer: Pick<OfferRow, "chain" | "store_id" | "name">): OfferLink | null {
  const search = SEARCHES[offer.chain];
  const term = offer.name.trim();
  if (!search || !term) return null;
  const href = search(encodeURIComponent(term), offer.store_id);
  return href ? { chain: chainLabel(offer.chain), href } : null;
}
