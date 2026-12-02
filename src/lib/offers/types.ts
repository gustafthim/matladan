/** The fields the app uses of a row from Primat's `GET /api/v3/prices?offers=1` (OpenAPI schema `PriceRow`). */
export interface OfferRow {
  chain: string;
  store_id: string;
  product_id: string;
  name: string;
  brand: string | null;
  category: string | null;
  price: number | null;
  offer_price: number | null;
  offer_label: string | null;
  offer_valid_until: string | null;
}
