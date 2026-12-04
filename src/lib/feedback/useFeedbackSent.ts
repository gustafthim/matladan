"use client";

import { useCallback, useSyncExternalStore } from "react";
import { alreadySent, FEEDBACK_STORAGE_KEY, feedbackWeek } from "./feedback";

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
 * Whether the visitor already gave feedback this week, remembered in localStorage across visits and tabs.
 * The server's snapshot says yes, so the card never flashes before storage has been read.
 */
export function useFeedbackSent() {
  const sent = useSyncExternalStore(
    subscribe,
    () => alreadySent(window.localStorage.getItem(FEEDBACK_STORAGE_KEY), new Date()),
    () => true,
  );

  const markSent = useCallback(() => {
    window.localStorage.setItem(FEEDBACK_STORAGE_KEY, feedbackWeek(new Date()));
    listeners.forEach((listener) => listener());
  }, []);

  return { sent, markSent };
}
