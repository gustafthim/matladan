import type { SelectedStore } from "@/lib/stores/selection";
import type { OfferRow } from "./types";

interface MockExtra {
  multiBuy?: [label: string, count: number];
  /** Only members get the offer price, as with ICA's Stammispris. */
  member?: boolean;
}

type MockProduct = [name: string, category: string, price: number, offerPrice: number, extra?: MockExtra];

const MOCK_PRODUCTS: MockProduct[] = [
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
  // A multi-buy whose offer price is the bundle's, as a chain may send it: one lime is not 10 kr.
  ["Lime 1 st", "Frukt & grönt > Frukt", 6, 10, { multiBuy: ["3 för 10", 3] }],
  ["Lövbiff", "Kött & fågel > Nöt", 115.95, 99.5, { member: true }],
];

/** Made-up offers in the shape of Primat's `PriceRow`, served while no Primat key is configured. */
export function mockOffers(store: Pick<SelectedStore, "chain" | "store_id">): OfferRow[] {
  return MOCK_PRODUCTS.map(([name, category, price, offerPrice, { multiBuy, member } = {}], index) => ({
    chain: store.chain,
    store_id: store.store_id,
    product_id: `mock-${index + 1}`,
    name,
    brand: null,
    category,
    price,
    offer_price: offerPrice,
    offer_label: multiBuy?.[0] ?? null,
    offer_valid_until: null,
    multi_count: multiBuy?.[1] ?? null,
    multi_price: null,
    member_price: member ? offerPrice : null,
  }));
}
