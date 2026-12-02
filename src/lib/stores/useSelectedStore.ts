"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { parseSelection, SELECTION_STORAGE_KEY, serializeSelection, type SelectedStore } from "./selection";
import type { Store } from "./types";

const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

const readRaw = () => window.localStorage.getItem(SELECTION_STORAGE_KEY);
const readRawOnServer = () => null;

/** The remembered store, read straight from storage (browser only). */
export function readSelectedStore(): SelectedStore | null {
  return parseSelection(readRaw());
}

/** The store the visitor picked, remembered in localStorage across visits and tabs. */
export function useSelectedStore() {
  const raw = useSyncExternalStore(subscribe, readRaw, readRawOnServer);
  const selected = useMemo(() => parseSelection(raw), [raw]);

  const select = useCallback((store: Store | SelectedStore) => {
    window.localStorage.setItem(SELECTION_STORAGE_KEY, serializeSelection(store));
    notify();
  }, []);

  const clear = useCallback(() => {
    window.localStorage.removeItem(SELECTION_STORAGE_KEY);
    notify();
  }, []);

  return { selected, select, clear };
}
