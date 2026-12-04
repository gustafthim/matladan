"use client";

import { useCallback, useMemo } from "react";
import { useDemoMode } from "@/lib/demo/mode";
import { storeKey } from "@/lib/stores/types";
import { useStoredItem } from "@/lib/useStoredItem";
import { EMPTY_PLAN, parsePlan, type Plan } from "./plan";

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
  const { raw, change } = useStoredItem(key);
  const plan = useMemo(() => (key ? parsePlan(raw) : EMPTY_PLAN), [key, raw]);

  const update = useCallback(
    (next: (plan: Plan) => Plan) => change((current) => JSON.stringify(next(parsePlan(current)))),
    [change],
  );

  return { plan, update };
}

/** The plan for the store in the mode the visitor is in. */
export function useStorePlan(store: { chain: string; store_id: string } | null) {
  return usePlan(store, useDemoMode().on);
}
