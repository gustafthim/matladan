"use client";

import { useCallback, useMemo, useState } from "react";
import { useDemoMode } from "@/lib/demo/mode";
import type { SelectedStore } from "@/lib/stores/selection";
import { useNearby } from "@/lib/useNearby";
import { useStoredItem } from "@/lib/useStoredItem";
import { detourStorageKey, extraStores, parseDetours, type Detours } from "./detours";
import { isoWeek } from "./plan";

/**
 * This week's detours for the store (`detours.ts`), remembered in localStorage, with the stores near and the
 * extra stores among them, nearest first, that Handla and the week's cost count. In demo mode only: outside
 * it there are none, nothing is stored and nothing is asked for.
 */
export function useDetours(store: Pick<SelectedStore, "chain" | "store_id">) {
  const { on: demo } = useDemoMode();
  const neighbours = useNearby(store);
  const [week] = useState(() => isoWeek(new Date()));
  const { raw, change } = useStoredItem(demo ? detourStorageKey(store, demo) : null);
  const detours = useMemo(() => parseDetours(raw, week), [raw, week]);
  const extra = useMemo(() => extraStores(neighbours, detours), [neighbours, detours]);

  const update = useCallback(
    (next: (detours: Detours) => Detours) =>
      change((current) => JSON.stringify(next(parseDetours(current, week)))),
    [change, week],
  );

  return { detours, neighbours, extra, update };
}
