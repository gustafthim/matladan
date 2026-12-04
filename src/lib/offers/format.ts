import { isMemberOffer } from "./member";
import { multiBuy } from "./multibuy";
import type { OfferRow } from "./types";

const PRICE = new Intl.NumberFormat("sv-SE", { style: "currency", currency: "SEK" });
const DAY = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "short", timeZone: "Europe/Stockholm" });

/** How an offer reads in the recipe drawer: its price, the usual price when higher, and the last day. */
export interface OfferFacts {
  /** One item's price, or a multi-buy's text ("3 för 10 kr"): its price per item only holds for the bundle. */
  price: string | null;
  usualPrice: string | null;
  /** The chain's own text ("Veckans pris"), unless the price already says it. */
  label: string | null;
  until: string | null;
  /** Only members get the price (Stammispris); everyone else pays the usual price. */
  member: boolean;
}

export function offerFacts(
  offer: Pick<
    OfferRow,
    "price" | "offer_price" | "offer_label" | "offer_valid_until" | "multi_count" | "multi_price" | "member_price"
  >,
): OfferFacts {
  const until = offerUntil(offer.offer_valid_until);
  const member = isMemberOffer(offer);
  // A members' campaign is priced by its member price; reading its label as a multi-buy would guess.
  const multi = member ? null : multiBuy(offer);
  if (multi) {
    const usual = offer.price !== null && offer.price * multi.count > multi.total ? offer.price : null;
    // "ord. 5,00 kr/st": the usual price is per item, the multi-buy's for them all.
    return { price: multi.label, usualPrice: usual === null ? null : `${PRICE.format(usual)}/st`, label: null, until, member };
  }
  const price = offer.offer_price ?? offer.price;
  const usual = offer.price !== null && price !== null && offer.price > price ? offer.price : null;
  return {
    price: price === null ? null : PRICE.format(price),
    usualPrice: usual === null ? null : PRICE.format(usual),
    label: offer.offer_label,
    until,
    member,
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
