"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { useBumpOnChange } from "@/lib/motion/feedback";
import { FILTER_GROUP_LABELS, groupFilters, type Filter } from "@/lib/recipes/filter";
import { useSpaceBelow } from "@/lib/useSpaceBelow";
import styles from "./FilterMenu.module.css";

/** About two rows of chips and the buttons: the open panel never gets shorter than this. */
const MIN_PANEL_PX = 220;

interface FilterMenuProps {
  filters: readonly Filter[];
  chosen: ReadonlySet<string>;
  /** How many recipes the chosen filters leave, for the close button. */
  matching: number;
  onToggle: (id: string) => void;
  onClear: () => void;
}

/** A "Filter" button opening every filter in a panel that floats over the page, grouped by kind. */
export function FilterMenu({ filters, chosen, matching, onToggle, onClear }: FilterMenuProps) {
  const [open, setOpen] = useState(false);
  const count = useBumpOnChange<HTMLSpanElement>(chosen.size);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rootRef = useSpaceBelow<HTMLDivElement>(open, MIN_PANEL_PX);

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };
  useDismiss(rootRef, open, close);

  return (
    <div ref={rootRef} className={styles.menu}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={chosen.size > 0 ? `Filter, ${chosen.size} valda` : "Filter"}
        onClick={() => setOpen(!open)}
      >
        Filter
        {chosen.size > 0 && (
          <span ref={count} className={styles.count} aria-hidden="true">
            {chosen.size}
          </span>
        )}
      </button>
      <div id={panelId} className={styles.panel} role="group" aria-label="Filter" hidden={!open}>
        {groupFilters(filters).map(({ group, filters: inGroup }) => (
          <div key={group} className={styles.section} role="group" aria-label={FILTER_GROUP_LABELS[group]}>
            {inGroup.map((filter) => (
              <button
                key={filter.id}
                type="button"
                className={styles.chip}
                aria-pressed={chosen.has(filter.id)}
                onClick={() => onToggle(filter.id)}
              >
                {filter.label}
              </button>
            ))}
          </div>
        ))}
        <div className={styles.actions}>
          {chosen.size > 0 && (
            <button type="button" className={styles.clear} onClick={onClear}>
              Rensa
            </button>
          )}
          <button type="button" className={styles.done} onClick={() => close(true)}>
            {matching === 1 ? "Visa 1 matlåda" : `Visa ${matching} matlådor`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Closes the open menu on Escape, giving focus back to its button, and on a press outside it. */
function useDismiss(rootRef: RefObject<HTMLElement | null>, open: boolean, close: (returnFocus: boolean) => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && closeRef.current(true);
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeRef.current(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, rootRef]);
}
