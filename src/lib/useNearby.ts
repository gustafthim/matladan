"use client";

import { useEffect, useState } from "react";
import { useDemoMode } from "@/lib/demo/mode";
import type { Neighbour } from "@/lib/offers/nearby";
import type { SelectedStore } from "@/lib/stores/selection";
import { loadedNearby, loadNearby } from "@/lib/week";

/**
 * The stores near the chosen one, for the recipe: in demo mode only, and none until they are there. Once this
 * page load has them they are there in the first render, so the lines under the ingredients don't jump in.
 */
export function useNearby(store: Pick<SelectedStore, "chain" | "store_id">): readonly Neighbour[] {
  const { on: demo } = useDemoMode();
  const [neighbours, setNeighbours] = useState(() => loadedNearby(store, demo));

  useEffect(() => {
    if (!demo) return;
    let cancelled = false;
    // A failed load shows nothing near: the week reads the same demo data and says what went wrong.
    loadNearby(store, demo).then(
      (value) => !cancelled && setNeighbours(value),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [store, demo]);

  return demo ? (neighbours ?? []) : [];
}
