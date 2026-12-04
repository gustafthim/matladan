"use client";

import type { ReactNode } from "react";
import { useBumpOnChange } from "@/lib/motion/feedback";
import styles from "./Bumped.module.css";

/** A value in running text, such as "3 av 9 klara": it lifts a moment each time `value` changes. */
export function Bumped({ value, children }: { value: unknown; children: ReactNode }) {
  const ref = useBumpOnChange<HTMLSpanElement>(value);
  return (
    <span ref={ref} className={styles.bumped}>
      {children}
    </span>
  );
}
