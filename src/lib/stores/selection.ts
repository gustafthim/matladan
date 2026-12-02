import type { Store } from "./types";

export const SELECTION_STORAGE_KEY = "matladan:butik";

/** The part of a store the app remembers between visits. */
export type SelectedStore = Pick<Store, "chain" | "store_id" | "name" | "address" | "city">;

export function serializeSelection(store: Store | SelectedStore): string {
  const { chain, store_id, name, address, city } = store;
  return JSON.stringify({ chain, store_id, name, address, city } satisfies SelectedStore);
}

/** Returns null for anything that is not a selection this app wrote. */
export function parseSelection(raw: string | null): SelectedStore | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isSelectedStore(value) ? value : null;
  } catch {
    return null;
  }
}

function isSelectedStore(value: unknown): value is SelectedStore {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.chain === "string" && typeof v.store_id === "string" && typeof v.name === "string";
}
