"use client";

import { useEffect, useState } from "react";
import { startTyping, type TypingHint } from "./typing";

/**
 * The text a self-typing placeholder shows now, or `null` while the static placeholder should show: before
 * the typing starts, under reduced motion, and for good once `enabled` has been false (the field got focus or
 * a value), so nothing moves under the visitor's cursor. Pass a `hint` that keeps its identity across renders.
 */
export function useTypingPlaceholder(hint: TypingHint, { enabled }: { enabled: boolean }): string | null {
  const [stopped, setStopped] = useState(!enabled);
  if (!enabled && !stopped) setStopped(true);
  const active = enabled && !stopped;

  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    return startTyping(hint, setTyped, {
      document,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)"),
    });
  }, [active, hint]);

  return active ? typed : null;
}
