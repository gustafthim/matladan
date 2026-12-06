import { loadDemoData } from "@/lib/demo/data";
import type { Pantry } from "@/lib/offers/ingredients";
import type { Recipe } from "@/lib/recipes/client";
import { storeKey } from "@/lib/stores/types";
import { loadPantry, pageCache } from "@/lib/week";
import { ownName } from "./items";
import { demoOwnRecipes, searchOwnRecipes } from "./search";

/** One press of "Visa recept": the store, the mode, the visitor's items and "Ta med veckans erbjudanden". */
export interface OwnSearch {
  store: { chain: string; store_id: string };
  demo: boolean;
  items: readonly string[];
  withOffers: boolean;
}

/** What a search found, for which items, and the store's offers that mark and price them in the drawer. */
export interface OwnResult {
  recipes: Recipe[];
  items: readonly string[];
  pantry: Pantry;
}

const results = pageCache<OwnResult>();

/** The same items, store, mode and switch are the same search, so it is asked once per page load. */
export function ownSearchKey({ store, demo, items, withOffers }: OwnSearch): string {
  return [demo ? "demo" : "live", storeKey(store), withOffers ? "offers" : "own", ...items.map(ownName)].join("|");
}

/** The recipes for a search, loaded once per page load; a failure is forgotten, so trying again asks again. */
export function loadOwnRecipes(search: OwnSearch): Promise<OwnResult> {
  return results.load(ownSearchKey(search), () => (search.demo ? loadDemo(search) : loadLive(search)));
}

/** The recipes for a search if this page load has them. */
export function loadedOwnRecipes(search: OwnSearch): OwnResult | undefined {
  return results.loaded(ownSearchKey(search));
}

async function loadLive({ store, items, withOffers }: OwnSearch): Promise<OwnResult> {
  const pantry = await loadPantry(store);
  return { pantry, items, recipes: await searchOwnRecipes(items, pantry, withOffers) };
}

async function loadDemo({ store, items }: OwnSearch): Promise<OwnResult> {
  const [data, pantry] = await Promise.all([loadDemoData(), loadPantry(store, true)]);
  return { pantry, items, recipes: demoOwnRecipes(data, store, items, pantry) };
}
