"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useDemoMode } from "@/lib/demo/mode";
import { failureOf, type Failure } from "@/lib/errors";
import { loadedOwnRecipes, loadOwnRecipes, ownSearchKey, type OwnResult, type OwnSearch } from "./load";

export type OwnState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; failure: Failure }
  | { status: "ready"; result: OwnResult };

/**
 * The recipes for the visitor's items. Nothing is asked until the visitor presses "Visa recept" (`show`): each press
 * is a Tiny Plates call, and a reload or a shared link shows the items and the button only. What shows stays until
 * the next press, however the items or the switch change meanwhile; `current` says whether it is for them as they
 * are now. A search this page load has made shows at once.
 */
export function useOwnRecipes(store: OwnSearch["store"], items: readonly string[], withOffers: boolean) {
  const { on: demo } = useDemoMode();
  const search = useMemo<OwnSearch>(() => ({ store, demo, items, withOffers }), [store, demo, items, withOffers]);
  const key = ownSearchKey(search);
  const [asked, setAsked] = useState<OwnSearch | null>(() => (loadedOwnRecipes(search) ? search : null));
  const [failed, setFailed] = useState<{ key: string; failure: Failure } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [, setLoaded] = useState(0);
  const askedKey = asked ? ownSearchKey(asked) : null;

  useEffect(() => {
    if (!asked) return;
    let cancelled = false;
    const loading = ownSearchKey(asked);
    loadOwnRecipes(asked).then(
      // What loaded is read from the page cache (`loadedOwnRecipes`); this only renders it.
      () => !cancelled && setLoaded((n) => n + 1),
      (error: unknown) => !cancelled && setFailed({ key: loading, failure: failureOf(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [asked, attempt]);

  const show = useCallback(() => {
    setFailed(null);
    if (askedKey === key) setAttempt((n) => n + 1);
    else setAsked(search);
  }, [askedKey, key, search]);

  return { state: stateOf(asked, askedKey, failed), current: askedKey === key, show };
}

function stateOf(
  asked: OwnSearch | null,
  askedKey: string | null,
  failed: { key: string; failure: Failure } | null,
): OwnState {
  if (!asked) return { status: "idle" };
  const result = loadedOwnRecipes(asked);
  if (result) return { status: "ready", result };
  if (failed?.key === askedKey) return { status: "error", failure: failed.failure };
  return { status: "loading" };
}
