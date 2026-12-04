"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { DISHES, type Dish } from "@/lib/landing/dishes";
import { notesHeld, setSearching, useNotesPaused } from "@/lib/landing/hold";
import { firstView, startRotation } from "@/lib/landing/rotation";
import styles from "./DishNotes.module.css";

/** Notes on the table at once. Short phones show two (DishNotes.module.css). */
const SLOTS = 3;

/**
 * The landing's notes: a question about what may be cheap this week and a dish for it, one note changing at a
 * time (`src/lib/landing/rotation.ts`). For the eye only, so hidden from screen readers; the header's button
 * pauses them, and they hold still while the search has the focus.
 */
export function DishNotes() {
  const [view, setView] = useState(() => firstView(SLOTS));

  useEffect(
    () =>
      startRotation(SLOTS, DISHES.length, setView, {
        document,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)"),
        held: notesHeld,
      }),
    [],
  );
  useSearchFocus();

  return (
    <ul className={styles.notes} aria-hidden="true" data-testid="dish-notes">
      {view.shown.map((index, slot) => (
        // A new key per change, so the new note comes in with its own animation.
        <li
          key={`${slot}-${view.changes[slot]}`}
          className={styles.slot}
          data-slot={slot}
          data-enter={DISHES[index].enter}
          data-first={view.changes[slot] === 0 || undefined}
          data-leaving={view.leaving === slot || undefined}
          style={{ "--order": slot } as CSSProperties}
        >
          <Note dish={DISHES[index]} />
        </li>
      ))}
    </ul>
  );
}

function Note({ dish }: { dish: Dish }) {
  const hint = <span className={styles.hint}>{dish.hint}</span>;
  return (
    <span
      className={styles.note}
      data-size={dish.size}
      data-accent={dish.accent || undefined}
      style={{ "--tilt": `${dish.tilt}deg` } as CSSProperties}
    >
      {dish.icon && <NoteIcon icon={dish.icon} />}
      <span className={styles.text}>
        {dish.hintFirst && hint}
        <span className={styles.dish}>{dish.dish}</span>
        {!dish.hintFirst && hint}
      </span>
    </span>
  );
}

const ICON_PATHS: Record<NonNullable<Dish["icon"]>, string[]> = {
  fish: ["M7.5 12c2.2-3.6 5-5.5 8-5.5 2.8 0 4.9 2.1 5.8 5.5-.9 3.4-3 5.5-5.8 5.5-3 0-5.8-1.9-8-5.5z", "M7.5 12 3 8.5v7z", "M17 10.6v.1"],
  leaf: ["M5 19.5C5 11 10 5 19.5 4.5 19.5 14 14 19 5.5 19", "M5 19.5 13.5 11"],
  pot: ["M4.5 10.5h15v4.5a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4z", "M2.5 10.5h2M19.5 10.5h2", "M9 7.5c0-1.2.9-2 2-2h2c1.1 0 2 .8 2 2"],
};

function NoteIcon({ icon }: { icon: NonNullable<Dish["icon"]> }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {ICON_PATHS[icon].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Holds the notes while the focus is in the store search, so nothing moves while the visitor types. */
function useSearchFocus() {
  useEffect(() => {
    const update = () => setSearching(document.activeElement?.closest("[data-tour=store-search]") != null);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    update();
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      setSearching(false);
    };
  }, []);
}

/** The header's pause button, on the landing only, where the notes move; none under reduced motion. */
export function NotesPause() {
  const { paused, toggle } = useNotesPaused();
  const onLanding = usePathname() === "/";
  if (!onLanding) return null;
  return (
    <button
      type="button"
      className={styles.pause}
      aria-label={paused ? "Spela rätterna" : "Pausa rätterna"}
      onClick={toggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {paused ? <path d="M8 5.5v13l10.5-6.5z" /> : <path d="M9 5.5v13M15 5.5v13" />}
      </svg>
    </button>
  );
}
