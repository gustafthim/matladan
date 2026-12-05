"use client";

import { useCallback, useMemo } from "react";
import { useStoredItem } from "@/lib/useStoredItem";
import { addItem, OWN_STORAGE_KEY, parseOwnItems, removeItem, type OwnItems, type OwnMatch } from "./items";

/**
 * Mina fynd's items, its toggle and its switch, remembered in localStorage, so someone at the clearance shelf finds
 * them again on the way back. One list for every store and mode: the items are the visitor's, not the store's.
 */
export function useOwnItems() {
  const { raw, change } = useStoredItem(OWN_STORAGE_KEY);
  const own = useMemo(() => parseOwnItems(raw), [raw]);

  const update = useCallback(
    (next: (own: OwnItems) => OwnItems) => change((current) => JSON.stringify(next(parseOwnItems(current)))),
    [change],
  );
  const add = useCallback((text: string) => update((own) => ({ ...own, items: addItem(own.items, text) })), [update]);
  const remove = useCallback(
    (item: string) => update((own) => ({ ...own, items: removeItem(own.items, item) })),
    [update],
  );
  const setMatch = useCallback((match: OwnMatch) => update((own) => ({ ...own, match })), [update]);
  const setWithOffers = useCallback((withOffers: boolean) => update((own) => ({ ...own, withOffers })), [update]);

  return { own, add, remove, setMatch, setWithOffers };
}
