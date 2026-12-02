/** A store as returned by Primat's `GET /api/v3/stores` (OpenAPI schema `Store`). */
export interface Store {
  chain: string;
  store_id: string;
  name: string;
  address: string | null;
  postcode: string | null;
  city: string | null;
  coordinates: { latitude: number | null; longitude: number | null };
  available: boolean;
  tier: "full" | "offers_only" | null;
  confirmed_at: string | null;
}

const CHAIN_LABELS: Record<string, string> = {
  ica: "ICA",
  coop: "Coop",
  willys: "Willys",
  hemkop: "Hemköp",
  lidl: "Lidl",
  citygross: "City Gross",
  // The demo's made-up chains (scripts/demo/generate.mjs).
  torgboden: "Torgboden",
  matkallan: "Matkällan",
  hornboden: "Hörnboden",
  prisbilla: "Prisbilla",
};

export function chainLabel(chain: string): string {
  return CHAIN_LABELS[chain] ?? chain;
}

/** The `chain:store_id` form Primat's `stores=` parameter takes. */
export function storeKey(store: Pick<Store, "chain" | "store_id">): string {
  return `${store.chain}:${store.store_id}`;
}
