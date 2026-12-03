"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useDemoMode } from "@/lib/demo/mode";
import { storeKey } from "@/lib/stores/types";
import { EMPTY_PLAN, parsePlan, type Plan } from "./plan";

const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** One plan per store and mode: a demo store's made-up week never mixes with a real one. */
export function planStorageKey(store: { chain: string; store_id: string }, demo: boolean): string {
  return `matladan:plan:v1:${demo ? "demo" : "live"}:${storeKey(store)}`;
}

/**
 * The week's plan for the store, remembered in localStorage across visits and tabs. Without a store it is the
 * empty plan, and changes go nowhere.
 */
export function usePlan(store: { chain: string; store_id: string } | null, demo: boolean) {
  const key = store ? planStorageKey(store, demo) : null;
  const raw = useSyncExternalStore(
    subscribe,
    () => (key ? window.localStorage.getItem(key) : null),
    () => null,
  );
  const plan = useMemo(() => (key ? parsePlan(raw) : EMPTY_PLAN), [key, raw]);

  const update = useCallback(
    (change: (plan: Plan) => Plan) => {
      if (!key) return;
      const next = change(parsePlan(window.localStorage.getItem(key)));
      window.localStorage.setItem(key, JSON.stringify(next));
      listeners.forEach((listener) => listener());
    },
    [key],
  );

  return { plan, update };
}

/** The plan for the store in the mode the visitor is in. */
export function useStorePlan(store: { chain: string; store_id: string } | null) {
  return usePlan(store, useDemoMode().on);
}
