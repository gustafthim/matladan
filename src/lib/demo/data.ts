import type { Store } from "@/lib/stores/types";

/** public/demo-data.json, built by scripts/demo/generate.mjs. All of it is made up. */
export interface DemoData {
  attribution: string;
  chains: Record<string, string>;
  stores: Store[];
  products: DemoProduct[];
  /** Per `chain:store_id`, per product id. */
  prices: Record<string, Record<string, DemoPrice>>;
  recipes: DemoRecipe[];
}

export interface DemoProduct {
  id: string;
  name: string;
  /** Made up, like everything in the demo. */
  brand: string;
  category: string;
  pack: { amount: number; unit: "g" | "ml" | "st" };
}

export interface DemoPrice {
  price: number;
  offer_price?: number;
  offer_label?: string;
  /** A "2 för …" offer: the price of one when buying `multi_count`. */
  multi_count?: number;
  multi_price?: number;
  /** Days left of the offer, counted from the day the data is loaded. */
  offer_days_left?: number;
}

export interface DemoRecipe {
  id: string;
  title: string;
  description: string;
  servings: number;
  minutes: { prep: number; cook: number };
  categories: string[];
  diets: string[];
  rating: { value: number; count: number };
  /** `amount` is in the product's pack unit. */
  ingredients: Array<{ product: string; amount: number; text: string; group: string | null }>;
  steps: string[];
  notes: string[];
}

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** The demo data failed to load; its status tells the error notice it was our site's trouble (src/lib/errors.ts). */
export class DemoDataError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "DemoDataError";
  }
}

let loading: Promise<DemoData> | null = null;
let loaded: DemoData | null = null;

/** The demo data, fetched once per page load and only when demo mode is on. */
export function loadDemoData(fetchFn: typeof fetch = fetch): Promise<DemoData> {
  loading ??= fetchFn(`${BASE_PATH}/demo-data.json`).then(async (response) => {
    if (!response.ok) throw new DemoDataError(`Demodatan svarade med HTTP ${response.status}.`, response.status);
    loaded = (await response.json()) as DemoData;
    return loaded;
  });
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

/** The demo data if this page load has it already (the store picker loads it), so a view can use it at once. */
export function loadedDemoData(): DemoData | null {
  return loaded;
}
