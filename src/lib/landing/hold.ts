"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the landing's notes may change: the visitor can pause them (the header's button, WCAG 2.2.2), and
 * they hold still while the search has the focus, so nothing moves while the visitor types. Kept for the visit
 * only, in one place shared by the button, the search and the notes.
 */
interface HoldState {
  paused: boolean;
  searching: boolean;
}

let state: HoldState = { paused: false, searching: false };
const listeners = new Set<() => void>();

function update(change: Partial<HoldState>) {
  const updated = { ...state, ...change };
  if (updated.paused === state.paused && updated.searching === state.searching) return;
  state = updated;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For the rotation's timer, which asks when a change is due rather than on every render. */
export function notesHeld(): boolean {
  return state.paused || state.searching;
}

export function setSearching(searching: boolean): void {
  update({ searching });
}

export function useNotesPaused(): { paused: boolean; toggle: () => void } {
  const paused = useSyncExternalStore(
    subscribe,
    () => state.paused,
    () => false,
  );
  return { paused, toggle: () => update({ paused: !state.paused }) };
}
