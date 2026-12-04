"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useBumpOnChange } from "@/lib/motion/feedback";
import { FILTER_GROUP_LABELS, groupFilters, MAX_ITEMS, type Filter } from "@/lib/recipes/filter";
import { useSpaceBelow } from "@/lib/useSpaceBelow";
import styles from "./FilterMenu.module.css";

/** About two rows of chips and the buttons: the open panel never gets shorter than this. */
const MIN_PANEL_PX = 220;

/** The most items to buy at full price, `MAX_ITEMS` for no limit, and how to change it. */
interface ItemLimitProps {
  value: number;
  onChange: (value: number) => void;
}

interface FilterMenuProps {
  filters: readonly Filter[];
  chosen: ReadonlySet<string>;
  /** How many filters are in use: the chosen chips and a set item limit. */
  inUse: number;
  /** The item limit's slider, in "Tid och inköp", where it narrows the recipes. */
  itemLimit?: ItemLimitProps;
  /** How many recipes the chosen filters leave, for the close button. */
  matching: number;
  onToggle: (id: string) => void;
  onClear: () => void;
}

/** A "Filter" button opening every filter in a panel that floats over the page, grouped by kind. */
export function FilterMenu({ filters, chosen, inUse, itemLimit, matching, onToggle, onClear }: FilterMenuProps) {
  const [open, setOpen] = useState(false);
  const count = useBumpOnChange<HTMLSpanElement>(inUse);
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
        aria-label={inUse > 0 ? `Filter, ${inUse} valda` : "Filter"}
        onClick={() => setOpen(!open)}
      >
        Filter
        {inUse > 0 && (
          <span ref={count} className={styles.count} aria-hidden="true">
            {inUse}
          </span>
        )}
      </button>
      <div id={panelId} className={styles.panel} role="group" aria-label="Filter" hidden={!open}>
        {groupFilters(filters, itemLimit ? ["effort"] : []).map(({ group, filters: inGroup }) => (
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
            {group === "effort" && itemLimit && <ItemLimit {...itemLimit} />}
          </div>
        ))}
        <div className={styles.actions}>
          {inUse > 0 && (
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

/**
 * A slider for the most items to buy at full price, from 1 to `MAX_ITEMS`, where the top means no limit. A
 * visible label and value, as the owner asked; a screen reader hears the value as text ("Högst 12 varor").
 */
function ItemLimit({ value, onChange }: ItemLimitProps) {
  const id = useId();
  const unlimited = value >= MAX_ITEMS;
  // How far along the track the thumb is, 0 to 1, for the tomato fill up to it (WebKit has no progress part).
  const fill = (value - 1) / (MAX_ITEMS - 1);

  return (
    <div className={styles.range}>
      <div className={styles.rangeHead}>
        <label htmlFor={id}>Varor att köpa</label>
        <span className={styles.rangeValue} aria-hidden="true">
          {unlimited ? "Ingen gräns" : `Högst ${value}`}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className={styles.slider}
        min={1}
        max={MAX_ITEMS}
        step={1}
        value={value}
        aria-valuetext={unlimited ? "Ingen gräns" : `Högst ${value} ${value === 1 ? "vara" : "varor"}`}
        style={{ "--fill": fill } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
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
