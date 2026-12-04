"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Feedback on what a tap changed, so the eye sees at once that it took: a count that changes lifts a moment
 * (`bump`), a check or a choice grows in (`pop`), and where the phone can, a confirmed action gives a short tick
 * (`tick`). The press itself is CSS (globals.css, "A press answers at once"). Under reduced motion nothing here
 * moves: the change shows as it is.
 */

/** Calm, the curve of the basket that receives a recipe: up quickly, down softly. */
const LIFT = { duration: 260, easing: "cubic-bezier(0.33, 1, 0.68, 1)" };
/** --ease-calm (globals.css). */
const GROW = { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };

export function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A count that changed lifts a little and settles: 1, then `to`, then 1 again. */
export function bump(element: Element | null | undefined, to = 1.12): void {
  if (!element || reducedMotion()) return;
  element.animate([{ scale: 1 }, { scale: to, offset: 0.35 }, { scale: 1 }], LIFT);
}

/** A check or a choice that was just made grows into place. */
export function pop(element: Element | null | undefined): void {
  if (!element || reducedMotion()) return;
  element.animate([{ scale: 0.6, opacity: 0.4 }, { scale: 1, opacity: 1 }], GROW);
}

/**
 * A short tick under the finger when something is confirmed, such as an item in the cart. Only where the browser
 * has the Vibration API (Chrome on Android); iPhone has no web haptics, so there it does nothing.
 */
export function tick(): void {
  navigator.vibrate?.(8);
}

/**
 * A ref for the element that shows `value`: it bumps (to `to`) each time the value changes, never on the first
 * render, so a count that is simply shown stays still.
 */
export function useBumpOnChange<T extends Element>(value: unknown, to?: number): RefObject<T | null> {
  const ref = useRef<T>(null);
  const shown = useRef(value);
  useLayoutEffect(() => {
    if (Object.is(shown.current, value)) return;
    shown.current = value;
    bump(ref.current, to);
  }, [value, to]);
  return ref;
}
