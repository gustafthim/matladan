"use client";

import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * A localStorage item, kept in step across components and tabs: what it holds (null on the server, and
 * without a key), and a change made from what it holds right then. Without a key, changes go nowhere.
 */
export function useStoredItem(key: string | null) {
  const raw = useSyncExternalStore(
    subscribe,
    () => (key ? window.localStorage.getItem(key) : null),
    () => null,
  );

  const change = useCallback(
    (next: (current: string | null) => string) => {
      if (!key) return;
      window.localStorage.setItem(key, next(window.localStorage.getItem(key)));
      listeners.forEach((listener) => listener());
    },
    [key],
  );

  return { raw, change };
}
