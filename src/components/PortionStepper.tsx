"use client";

import { useBumpOnChange } from "@/lib/motion/feedback";
import { MAX_PORTIONS } from "@/lib/plan/plan";
import styles from "./PortionStepper.module.css";

interface PortionStepperProps {
  value: number;
  onChange: (value: number) => void;
  /** What the count is of, for screen readers: "Antal matlådor" or "Antal matlådor av Linssoppa". */
  label: string;
  /** The lowest count; 0 lets the stepper take a recipe out of the basket. */
  min?: number;
  /** The tour's name for it (`data-tour`), where a step points at it. */
  tour?: string;
}

/** − 14 matlådor +: Apple's stepper, with the count between the buttons. */
export function PortionStepper({ value, onChange, label, min = 1, tour }: PortionStepperProps) {
  const count = useBumpOnChange<HTMLOutputElement>(value);
  return (
    <div className={styles.stepper} role="group" aria-label={label} data-tour={tour}>
      <button
        type="button"
        className={styles.step}
        aria-label="En matlåda färre"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <span aria-hidden="true">−</span>
      </button>
      <output ref={count} className={styles.value} aria-live="polite">
        {value} {value === 1 ? "matlåda" : "matlådor"}
      </output>
      <button
        type="button"
        className={styles.step}
        aria-label="En matlåda till"
        disabled={value >= MAX_PORTIONS}
        onClick={() => onChange(value + 1)}
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
