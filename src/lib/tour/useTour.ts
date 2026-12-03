"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseIntros, parseMain, receive, type Progress } from "./progress";
import type { TourEvent } from "./steps";

/** The main tour's step, or "done" or "skipped". */
export const TOUR_STORAGE_KEY = "matladan:tour:v1";
/** The first-visit intros of Handla and Laga, as JSON: { "handla": "done", "laga": "cook" }. */
export const TOUR_INTROS_STORAGE_KEY = "matladan:tour:intros:v1";
/** The event a component sends when the visitor does what a step asks (`tourEvent`). */
export const TOUR_EVENT = "matladan:tour";

const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Both keys in one string, so the snapshot only changes when the stored tour does. */
function readRaw(): string {
  const storage = window.localStorage;
  return JSON.stringify([storage.getItem(TOUR_STORAGE_KEY), storage.getItem(TOUR_INTROS_STORAGE_KEY)]);
}

function parseRaw(raw: string): Progress {
  const [main, intros] = JSON.parse(raw) as [string | null, string | null];
  return { main: parseMain(main), intros: parseIntros(intros) };
}

/** Where the visitor is in the tour, read straight from storage (browser only). */
export function readProgress(): Progress {
  return parseRaw(readRaw());
}

/** Changes the stored tour, and tells every `useTour` when it changed. */
export function updateProgress(change: (progress: Progress) => Progress): void {
  const before = readProgress();
  const next = change(before);
  if (next.main === before.main && JSON.stringify(next.intros) === JSON.stringify(before.intros)) return;
  window.localStorage.setItem(TOUR_STORAGE_KEY, next.main);
  window.localStorage.setItem(TOUR_INTROS_STORAGE_KEY, JSON.stringify(next.intros));
  listeners.forEach((listener) => listener());
}

/** Tells the tour the visitor did something a step may be waiting for. */
export function tourEvent(event: TourEvent): void {
  window.dispatchEvent(new CustomEvent<TourEvent>(TOUR_EVENT, { detail: event }));
}

/**
 * The tour answers its events here, once per page, rather than in a component: an event sent before the tour's
 * effects ran, or while it shows nothing, still counts. Set up by the first import, in the browser; a hot reload
 * replaces the listener instead of adding a second.
 */
function listen(): void {
  const slot = window as unknown as { __matladanTour?: (event: Event) => void };
  if (slot.__matladanTour) window.removeEventListener(TOUR_EVENT, slot.__matladanTour);
  slot.__matladanTour = (event) =>
    updateProgress((progress) => receive(progress, (event as CustomEvent<TourEvent>).detail));
  window.addEventListener(TOUR_EVENT, slot.__matladanTour);
}

if (typeof window !== "undefined") listen();

/** Where the visitor is in the tour, remembered in localStorage across views, visits and tabs; null on the server. */
export function useTour(): Progress | null {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  return useMemo(() => (raw === null ? null : parseRaw(raw)), [raw]);
}
