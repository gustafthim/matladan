"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseMain, receive, type Progress } from "./progress";
import type { TourEvent } from "./steps";

/**
 * The tour's step, or "done" or "skipped". (Handla's and Laga's first-visit intros, gone now, kept theirs under
 * `matladan:tour:intros:v1`, which nothing reads any more.)
 */
export const TOUR_STORAGE_KEY = "matladan:tour:v1";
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

/** The stored step as it is, so the snapshot only changes when the stored tour does; "" for none. */
function readRaw(): string {
  return window.localStorage.getItem(TOUR_STORAGE_KEY) ?? "";
}

function parseRaw(raw: string): Progress {
  return { main: parseMain(raw || null) };
}

/** Where the visitor is in the tour, read straight from storage (browser only). */
export function readProgress(): Progress {
  return parseRaw(readRaw());
}

/** Changes the stored tour, and tells every `useTour` when it changed. */
export function updateProgress(change: (progress: Progress) => Progress): void {
  const before = readProgress();
  const next = change(before);
  if (next.main === before.main) return;
  window.localStorage.setItem(TOUR_STORAGE_KEY, next.main);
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
