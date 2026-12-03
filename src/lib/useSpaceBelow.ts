"use client";

import { useLayoutEffect, useRef } from "react";

/** The gap kept between a floating list and the bottom of the window. */
const MARGIN_PX = 22;

/**
 * Room left under the element while `open`, set as its `--space-below` CSS variable, so a list floating under
 * it can end inside the window instead of growing the page. It never gets less than `minimum` pixels.
 */
export function useSpaceBelow<T extends HTMLElement>(open: boolean, minimum: number) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!open || !element) return;
    // The visual viewport shrinks when a phone's keyboard opens; the window does not.
    const viewport = window.visualViewport;
    const measure = () => {
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const space = bottom - element.getBoundingClientRect().bottom - MARGIN_PX;
      element.style.setProperty("--space-below", `${Math.max(space, minimum)}px`);
    };
    measure();
    const target = viewport ?? window;
    target.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      target.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [open, minimum]);

  return ref;
}
