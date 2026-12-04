/** The fields the app uses of a row from Primat's `GET /api/v3/prices?offers=1` (OpenAPI schema `PriceRow`). */
export interface OfferRow {
  chain: string;
  store_id: string;
  product_id: string;
  name: string;
  brand: string | null;
  category: string | null;
  price: number | null;
  /** For a multi-buy it is unclear whether this is one item's price or the bundle's: `multiBuy` reads the offer. */
  offer_price: number | null;
  /** The chain's own text: "Veckans pris", "3 för 10", "2 för 105,80", "3 för 2". */
  offer_label: string | null;
  offer_valid_until: string | null;
  /**
   * A multi-buy's count and price, when Primat has them. By Primat's docs the price is per item when buying the
   * count (7 with 5 is "5 för 35"); PriceRow doesn't document them, so they are only a fallback to the label.
   */
  multi_count?: number | null;
  multi_price?: number | null;
  /**
   * The members' price (ICA's Stammispris), set only while one runs. Primat's `offer_price` includes member
   * campaigns, and no field says a campaign is members-only: `isMemberOffer` reads it from the two prices.
   */
  member_price?: number | null;
}
