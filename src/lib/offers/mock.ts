import type { SelectedStore } from "@/lib/stores/selection";
import type { OfferRow } from "./types";

const MOCK_PRODUCTS: Array<[name: string, category: string, price: number, offerPrice: number]> = [
  ["Kycklingfilé", "Kött & fågel > Kyckling", 119, 89],
  ["Laxfilé", "Fisk & skaldjur > Fisk", 159, 119],
  ["Nötfärs", "Kött & fågel > Färs", 89, 69],
  ["Broccoli", "Frukt & grönt > Grönsaker", 25, 15],
  ["Paprika", "Frukt & grönt > Grönsaker", 15, 10],
  ["Jasminris", "Skafferi > Ris", 39, 29],
  ["Pasta penne", "Skafferi > Pasta", 22, 15],
  ["Krossade tomater", "Skafferi > Konserver", 14, 10],
  ["Kikärtor", "Skafferi > Konserver", 16, 11],
  ["Fetaost", "Mejeri > Ost", 35, 25],
];

/** Made-up offers in the shape of Primat's `PriceRow`, served while no Primat key is configured. */
export function mockOffers(store: Pick<SelectedStore, "chain" | "store_id">): OfferRow[] {
  return MOCK_PRODUCTS.map(([name, category, price, offerPrice], index) => ({
    chain: store.chain,
    store_id: store.store_id,
    product_id: `mock-${index + 1}`,
    name,
    brand: null,
    category,
    price,
    offer_price: offerPrice,
    offer_label: null,
    offer_valid_until: null,
  }));
}
