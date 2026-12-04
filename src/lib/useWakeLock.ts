"use client";

import { useEffect } from "react";

/**
 * Keeps the screen on while `active`, as a recipe open to cook from needs: hands are busy, and a dark screen
 * would have to be unlocked mid-step. The browser drops the lock when the page is hidden, so it is asked for
 * again when the page comes back. Where the Screen Wake Lock API is missing, or a request is refused (low
 * battery, a page not in front), nothing happens: the screen just keeps its usual timeout.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let released = false;

    const request = async () => {
      try {
        const next = await navigator.wakeLock.request("screen");
        if (released) await next.release();
        else lock = next;
      } catch {
        // Refused: the screen keeps its usual timeout, which is all a refusal costs.
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible" && (!lock || lock.released)) void request();
    };

    void request();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void lock?.release();
    };
  }, [active]);
}
