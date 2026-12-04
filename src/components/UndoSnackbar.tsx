"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./UndoSnackbar.module.css";

export interface Notice {
  /** New for every notice, so the time starts over even when the text is the same. */
  id: number;
  text: string;
  open: boolean;
}

/** Long enough to read the message and reach for Ångra. */
const SHOWN_MS = 5000;

/**
 * A floating bar at the bottom that says what just happened, with an undo. It never takes the focus, but Tab
 * reaches it, Ctrl+Z (⌘Z) undoes from anywhere, and the time stands still while it is pointed at or focused.
 * The message is also in a live region, so a screen reader hears it.
 */
export function UndoSnackbar({
  notice,
  onUndo,
  onClose,
  contained = false,
}: {
  notice: Notice | null;
  onUndo: () => void;
  onClose: () => void;
  /**
   * Inside a scrolling panel (the recipe drawer) rather than over the view: the bar sits at the bottom of the
   * positioned box it is in, which keeps it in view, instead of over the tab bar.
   */
  contained?: boolean;
}) {
  // Held for one notice: the next one starts its own time, even if the pointer never left.
  const [heldFor, setHeldFor] = useState<number | null>(null);
  const latest = useRef({ onUndo, onClose });
  useEffect(() => {
    latest.current = { onUndo, onClose };
  });

  const open = notice?.open ?? false;
  const id = notice?.id;
  const held = id !== undefined && heldFor === id;

  useEffect(() => {
    if (!open || held) return;
    const timer = setTimeout(() => latest.current.onClose(), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [open, held, id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      latest.current.onUndo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      {/* Always in the page, so the screen reader hears each new message; the bar itself hides when closed. */}
      <p className={styles.visuallyHidden} role="status">
        {open ? notice?.text : ""}
      </p>
      <div
        className={styles.snackbar}
        data-open={open ? "" : undefined}
        data-contained={contained ? "" : undefined}
        onPointerEnter={(event) => event.pointerType === "mouse" && setHeldFor(id ?? null)}
        onPointerLeave={() => setHeldFor(null)}
        onFocus={() => setHeldFor(id ?? null)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setHeldFor(null);
        }}
      >
        <p className={styles.message} aria-hidden="true">
          {notice?.text}
        </p>
        {open && (
          <button type="button" className={styles.undo} onClick={onUndo} aria-keyshortcuts="Control+Z Meta+Z">
            Ångra
          </button>
        )}
      </div>
    </>
  );
}
