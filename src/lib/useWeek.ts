"use client";

import { useCallback, useEffect, useState } from "react";
import type { SelectedStore } from "@/lib/stores/selection";
import { useDemoMode } from "@/lib/demo/mode";
import { loadWeek, type Week } from "@/lib/week";

export type WeekState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; week: Week };

/** The store's week for a view: loaded once per page load and shared by the list and the recipe view. */
export function useWeek(store: Pick<SelectedStore, "chain" | "store_id">) {
  const [state, setState] = useState<WeekState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const { on: demo } = useDemoMode();

  useEffect(() => {
    let cancelled = false;
    loadWeek(store, demo)
      .then((week) => !cancelled && setState({ status: "ready", week }))
      .catch((error: unknown) => !cancelled && setState({ status: "error", message: errorMessage(error) }));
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Okänt fel.";
}
