"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SelectedStore } from "@/lib/stores/selection";
import { useDemoMode } from "@/lib/demo/mode";
import { failureOf, type Failure } from "@/lib/errors";
import { withOwnRecipes } from "@/lib/own/basket";
import type { Plan } from "@/lib/plan/plan";
import { loadedWeek, loadWeek, type Week } from "@/lib/week";

export type WeekState = { status: "loading" } | { status: "error"; failure: Failure } | { status: "ready"; week: Week };

/**
 * The store's week for a view: loaded once per page load and shared by every /matlador/ view.
 * A week already loaded is there in the first render, without waiting for the effect: React runs effects
 * only once the view transition into the view has finished, so the recipe would wait for the slide, and
 * forever if the transition never finishes (seen in WebKit on a slow CI machine).
 */
export function useWeek(store: Pick<SelectedStore, "chain" | "store_id">) {
  const { on: demo } = useDemoMode();
  const [state, setState] = useState<WeekState>(() => {
    const week = loadedWeek(store, demo);
    return week ? { status: "ready", week } : { status: "loading" };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadWeek(store, demo)
      .then((week) => !cancelled && setState({ status: "ready", week }))
      .catch((error: unknown) => !cancelled && setState({ status: "error", failure: failureOf(error) }));
    return () => {
      cancelled = true;
    };
  }, [store, demo, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}

/**
 * The week for a view of the basket (Veckan, Handla, Klart): its recipes, and the basket's recipes found for the
 * visitor's own items, which the week never had (`withOwnRecipes`).
 */
export function useBasketWeek(store: Pick<SelectedStore, "chain" | "store_id">, plan: Plan) {
  const { state, retry } = useWeek(store);
  const withOwn = useMemo<WeekState>(() => {
    if (state.status !== "ready") return state;
    const recipes = withOwnRecipes(state.week.recipes, plan);
    return recipes === state.week.recipes ? state : { status: "ready", week: { ...state.week, recipes: [...recipes] } };
  }, [state, plan]);
  return { state: withOwn, retry };
}
