"use client";

import { useCallback, useSyncExternalStore } from "react";

export const DEMO_STORAGE_KEY = "matladan:demo";

const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Whether demo mode is on, read straight from storage (browser only). Off unless the visitor turned it on. */
export function readDemoMode(): boolean {
  return window.localStorage.getItem(DEMO_STORAGE_KEY) === "on";
}

/** Demo mode, remembered in localStorage across visits and tabs. */
export function useDemoMode() {
  const on = useSyncExternalStore(subscribe, readDemoMode, () => false);

  const setOn = useCallback((next: boolean) => {
    if (next) window.localStorage.setItem(DEMO_STORAGE_KEY, "on");
    else window.localStorage.removeItem(DEMO_STORAGE_KEY);
    listeners.forEach((listener) => listener());
  }, []);

  return { on, setOn };
}
