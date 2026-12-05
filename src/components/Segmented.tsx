"use client";

import { useId } from "react";
import styles from "./Segmented.module.css";

export interface Segment<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  /** The group's name for a screen reader, such as "Recept från". */
  label: string;
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The tour's mark (Tour.tsx), on the whole control. */
  tour?: string;
}

/**
 * Two or more choices side by side on a pane of glass, the chosen one tomato: Matlådor's mode and Mina fynd's
 * "Någon av varorna | Alla varor". Native radios, as the feedback form's rating, so the arrow keys and a screen
 * reader's "1 av 2" are the browser's own.
 */
export function Segmented<T extends string>({ label, segments, value, onChange, tour }: SegmentedProps<T>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={styles.group} data-tour={tour}>
      {segments.map((segment) => (
        <label key={segment.value} className={styles.segment}>
          <input
            type="radio"
            name={name}
            value={segment.value}
            checked={segment.value === value}
            onChange={() => onChange(segment.value)}
            className={styles.radio}
          />
          <span className={styles.face}>{segment.label}</span>
        </label>
      ))}
    </div>
  );
}
