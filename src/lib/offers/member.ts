import type { OfferRow } from "./types";

type Prices = Pick<OfferRow, "price" | "offer_price" | "member_price">;

/**
 * A members-only campaign, such as ICA's Stammispris. Primat folds member campaigns into `offer_price` and
 * sets `member_price` only while a member price runs, with no flag of its own, so an offer price that is the
 * member price is the members' campaign.
 */
export function isMemberOffer(offer: Prices): boolean {
  const { offer_price: offerPrice, member_price: memberPrice } = offer;
  if (offerPrice === null || memberPrice === null || memberPrice === undefined) return false;
  return Math.abs(offerPrice - memberPrice) < 0.005;
}

/**
 * What everyone pays for one pack: the campaign price, unless only members get it, then the usual price. The
 * app doesn't know whether the visitor is a member, so the week's cost never counts a member price.
 */
export function publicPrice(offer: Prices): number | null {
  return isMemberOffer(offer) ? offer.price : (offer.offer_price ?? offer.price);
}

/** What each chain calls its members' price; one it doesn't name here gets the plain word. */
const MEMBER_PRICE_NAMES: Record<string, string> = { ica: "Stammispris", hemkop: "Klubbpris" };

/** "Stammispris" at ICA, "Klubbpris" at Hemköp, "Medlemspris" elsewhere. */
export function memberPriceName(chain: string): string {
  return MEMBER_PRICE_NAMES[chain] ?? "Medlemspris";
}
