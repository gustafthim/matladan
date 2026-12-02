"use client";

import { useRouter } from "next/navigation";
import { useDemoMode } from "@/lib/demo/mode";
import { useSelectedStore } from "@/lib/stores/useSelectedStore";
import styles from "./DemoToggle.module.css";

/**
 * Switches between real data and the made-up demo data. The two have different stores, so switching
 * forgets the chosen store and starts over at the store picker.
 */
export function DemoToggle() {
  const { on, setOn } = useDemoMode();
  const { clear } = useSelectedStore();
  const router = useRouter();

  const toggle = () => {
    setOn(!on);
    clear();
    router.push("/", { transitionTypes: ["nav-back"] });
  };

  return (
    <button type="button" role="switch" aria-checked={on} className={styles.toggle} onClick={toggle}>
      <span className={styles.track} aria-hidden="true">
        <span className={styles.thumb} />
      </span>
      Demo
    </button>
  );
}

/** The data credit the sources require, or, in demo mode, that the data is made up. */
export function Credits() {
  const { on } = useDemoMode();

  if (on) return <p className={styles.credits}>Påhittad demodata</p>;
  return (
    <p className={styles.credits}>
      Prisdata från <a href="https://primat.nu/">primat.nu</a> <span aria-hidden="true">|</span> Recept från{" "}
      <a href="https://www.tinyplates.dev/">Tiny Plates</a>
    </p>
  );
}
