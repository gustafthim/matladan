import { loadDemoData } from "@/lib/demo/data";
import { demoWeek } from "@/lib/demo/week";
import { offersToPantry, type Pantry } from "@/lib/offers/ingredients";
import { getOfferLoader } from "@/lib/offers/source";
import { fetchRecipes, type Recipe } from "@/lib/recipes/client";
import type { SelectedStore } from "@/lib/stores/selection";
import { storeKey } from "@/lib/stores/types";

/** A store's week: its offers as a pantry, and the lunchbox recipes they make. */
export interface Week {
  pantry: Pantry;
  recipes: Recipe[];
}

type StoreRef = Pick<SelectedStore, "chain" | "store_id">;

const loadOffers = getOfferLoader();
const weeks = new Map<string, Promise<Week>>();

/**
 * The store's week, loaded once per page load and shared by the list and the recipe view, so opening a
 * recipe costs no request. In demo mode it comes from the made-up demo data instead of the APIs.
 * A failed load is forgotten, so trying again asks again.
 */
export function loadWeek(store: StoreRef, demo = false): Promise<Week> {
  const key = `${demo ? "demo" : "live"}:${storeKey(store)}`;
  const cached = weeks.get(key);
  if (cached) return cached;

  const week = demo ? loadDemoData().then((data) => demoWeek(data, store)) : fetchWeek(store);
  weeks.set(key, week);
  week.catch(() => weeks.delete(key));
  return week;
}

async function fetchWeek(store: StoreRef): Promise<Week> {
  const pantry = offersToPantry(await loadOffers(store));
  if (pantry.size === 0) return { pantry, recipes: [] };
  return { pantry, recipes: await fetchRecipes([...pantry.keys()]) };
}
