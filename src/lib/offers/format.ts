import type { OfferRow } from "./types";

const PRICE = new Intl.NumberFormat("sv-SE", { style: "currency", currency: "SEK" });
const DAY = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "short", timeZone: "Europe/Stockholm" });

/** How an offer reads in the recipe drawer: its price, the usual price when higher, and the last day. */
export interface OfferFacts {
  price: string | null;
  usualPrice: string | null;
  until: string | null;
}

export function offerFacts(offer: Pick<OfferRow, "price" | "offer_price" | "offer_valid_until">): OfferFacts {
  const price = offer.offer_price ?? offer.price;
  const usual = offer.price !== null && price !== null && offer.price > price ? offer.price : null;
  return {
    price: price === null ? null : PRICE.format(price),
    usualPrice: usual === null ? null : PRICE.format(usual),
    until: offerUntil(offer.offer_valid_until),
  };
}

/** "89,00 kr". */
export function formatPrice(amount: number): string {
  return PRICE.format(amount);
}

/** Primat gives the end as an instant ("2026-12-25T22:59:59Z"); shoppers think in Swedish days. */
export function offerUntil(validUntil: string | null): string | null {
  if (!validUntil) return null;
  const until = new Date(validUntil);
  return Number.isNaN(until.getTime()) ? null : DAY.format(until);
}
