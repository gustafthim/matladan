import { loadDemoData, loadedDemoData, type DemoData } from "@/lib/demo/data";
import { demoRecipes, demoWeek } from "@/lib/demo/week";
import { offersToPantry, type Pantry } from "@/lib/offers/ingredients";
import type { Neighbour } from "@/lib/offers/nearby";
import { getOfferLoader } from "@/lib/offers/source";
import type { Recipe } from "@/lib/recipes/client";
import { searchRecipes } from "@/lib/recipes/search";
import type { SelectedStore } from "@/lib/stores/selection";
import { nearbyStores } from "@/lib/stores/nearby";
import { storeKey } from "@/lib/stores/types";

/** A store's week: its offers as a pantry, and the lunchbox recipes they make. */
export interface Week {
  pantry: Pantry;
  recipes: Recipe[];
}

type StoreRef = Pick<SelectedStore, "chain" | "store_id">;

const loadOffers = getOfferLoader();
const weeks = pageCache<Week>();
const pantries = pageCache<Pantry>();
const neighbours = pageCache<Neighbour[]>();

/**
 * The store's week, loaded once per page load and shared by the list and the recipe drawer, so opening a
 * recipe costs no request. In demo mode it comes from the made-up demo data instead of the APIs.
 * A failed load is forgotten, so trying again asks again.
 */
export function loadWeek(store: StoreRef, demo = false): Promise<Week> {
  return weeks.load(weekKey(store, demo), () =>
    demo ? loadDemoData().then((data) => demoWeek(data, store)) : fetchWeek(store),
  );
}

/**
 * The store's week if this page load already has it, so a view can show it in its first render. A demo week is
 * made here from the demo data the store picker has loaded: waiting for the view's effect, the list slid in on its
 * skeleton and swapped to the cards mid-slide, since React runs the effects of a view only after the transition.
 */
export function loadedWeek(store: StoreRef, demo = false): Week | undefined {
  const key = weekKey(store, demo);
  const week = weeks.loaded(key);
  const data = demo && !week ? loadedDemoData() : null;
  return data ? weeks.keep(key, demoWeek(data, store)) : week;
}

/**
 * Only the store's offers as a pantry, for Mina fynd: the week's own when this page load has it, else
 * the offers alone, so the view costs no search of the whole week's recipes.
 */
export function loadPantry(store: StoreRef, demo = false): Promise<Pantry> {
  const week = loadedWeek(store, demo);
  if (week) return Promise.resolve(week.pantry);
  if (demo) return loadWeek(store, true).then(({ pantry }) => pantry);
  return pantries.load(weekKey(store, demo), async () => offersToPantry(await loadOffers(store)));
}

/**
 * The stores near the chosen one with their recipes priced there, for the recipe's "billigare hos …". Only
 * in demo mode, from the demo data the week already loaded. Outside it there is none and no request: real
 * data costs a Primat call per store, and the key's quota can't take two more stores a visit (README.md).
 */
export function loadNearby(store: StoreRef, demo = false): Promise<Neighbour[]> {
  if (!demo) return Promise.resolve([]);
  return neighbours.load(storeKey(store), () => loadDemoData().then((data) => demoNeighbours(data, store)));
}

/** The stores near the chosen one if this page load already has them; none outside demo mode. */
export function loadedNearby(store: StoreRef, demo = false): Neighbour[] | undefined {
  return demo ? neighbours.loaded(storeKey(store)) : [];
}

function demoNeighbours(data: DemoData, store: StoreRef): Neighbour[] {
  return nearbyStores(data.stores, store).map((near) => ({
    ...near,
    recipes: new Map(demoRecipes(data, near.store).map((recipe) => [recipe.id, recipe])),
  }));
}

/** Loads by key once per page load, keeps what loaded for a first render, and forgets a failure. */
export function pageCache<T>() {
  const pending = new Map<string, Promise<T>>();
  const done = new Map<string, T>();
  return {
    load(key: string, start: () => Promise<T>): Promise<T> {
      const cached = pending.get(key);
      if (cached) return cached;
      const value = start();
      pending.set(key, value);
      value.then(
        (result) => done.set(key, result),
        () => pending.delete(key),
      );
      return value;
    },
    loaded: (key: string): T | undefined => done.get(key),
    /** Keeps a value made at once, as if it had loaded. */
    keep(key: string, value: T): T {
      done.set(key, value);
      pending.set(key, Promise.resolve(value));
      return value;
    },
  };
}

function weekKey(store: StoreRef, demo: boolean): string {
  return `${demo ? "demo" : "live"}:${storeKey(store)}`;
}

async function fetchWeek(store: StoreRef): Promise<Week> {
  const pantry = offersToPantry(await loadOffers(store));
  if (pantry.size === 0) return { pantry, recipes: [] };
  return { pantry, recipes: await searchRecipes(pantry) };
}
