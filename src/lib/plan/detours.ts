/**
 * "Värt en omväg": the stores near the chosen one that the visitor also shops at this week, and the
 * suggestions put off with "Inte nu". Plain data and pure updates, kept in localStorage per store and mode, and
 * only for the ISO week they were made in: next week's offers are other offers.
 */

import { MAX_EXTRA_STORES, type Neighbour } from "@/lib/offers/nearby";
import { storeKey, type Store } from "@/lib/stores/types";

type StoreRef = Pick<Store, "chain" | "store_id">;

export interface Detours {
  /** The ISO week they hold for ("2026-W49"). */
  week: string;
  /** The extra stores, by store key, in the order chosen; at most two. */
  stores: string[];
  /** The suggestions put off with "Inte nu", by recipe and store (`dismissKey`). */
  dismissed: string[];
}

/** What the recipe's "Värt en omväg" card shows: the suggestion, the confirmation that it was taken, or none. */
export type DetourState = "suggest" | "chosen" | null;

/** One set per store and mode, as the plan: a demo store's detours never mix with a real one's. */
export function detourStorageKey(store: StoreRef, demo: boolean): string {
  return `matladan:detours:v1:${demo ? "demo" : "live"}:${storeKey(store)}`;
}

/** What is stored, for `week`; anything stored in another week, or unreadable, is none. */
export function parseDetours(raw: string | null, week: string): Detours {
  const none: Detours = { week, stores: [], dismissed: [] };
  if (!raw) return none;
  try {
    const value = JSON.parse(raw) as Partial<Detours>;
    if (value.week !== week) return none;
    return { week, stores: strings(value.stores).slice(0, MAX_EXTRA_STORES), dismissed: strings(value.dismissed) };
  } catch {
    return none;
  }
}

/** "Handla där också": the store becomes an extra store, unless the week has two already. */
export function addStore(detours: Detours, store: StoreRef): Detours {
  const key = storeKey(store);
  if (detours.stores.includes(key) || detours.stores.length >= MAX_EXTRA_STORES) return detours;
  return { ...detours, stores: [...detours.stores, key] };
}

/** "Ångra": the store is no extra store any more. */
export function removeStore(detours: Detours, store: StoreRef): Detours {
  const key = storeKey(store);
  return { ...detours, stores: detours.stores.filter((other) => other !== key) };
}

/** "Inte nu": the store isn't suggested for the recipe again this week. */
export function dismiss(detours: Detours, recipeId: string, store: StoreRef): Detours {
  const key = dismissKey(recipeId, store);
  if (detours.dismissed.includes(key)) return detours;
  return { ...detours, dismissed: [...detours.dismissed, key] };
}

/**
 * The card for the recipe and the store worth a detour for it: the confirmation once it is an extra store,
 * none once put off for the recipe or once the week has its two extra stores, else the suggestion.
 */
export function detourState(detours: Detours, recipeId: string, store: StoreRef): DetourState {
  if (detours.stores.includes(storeKey(store))) return "chosen";
  if (detours.dismissed.includes(dismissKey(recipeId, store))) return null;
  return detours.stores.length < MAX_EXTRA_STORES ? "suggest" : null;
}

/** The extra stores among the stores near, nearest first: one no longer near is left out. */
export function extraStores(neighbours: readonly Neighbour[], detours: Detours): Neighbour[] {
  return neighbours.filter((neighbour) => detours.stores.includes(storeKey(neighbour.store)));
}

function dismissKey(recipeId: string, store: StoreRef): string {
  return `${storeKey(store)} ${recipeId}`;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
