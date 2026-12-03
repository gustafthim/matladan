"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { totalPortions } from "@/lib/plan/plan";
import { useStorePlan } from "@/lib/plan/usePlan";
import { useSelectedStore } from "@/lib/stores/useSelectedStore";
import styles from "./BasketButton.module.css";

/** The views the basket button floats over: the week's lunchboxes and a recipe, not the basket's own views. */
const SHOWN_ON = ["/matlador", "/matlador/recept"];

/**
 * A round button in the bottom right corner that opens the week's plan, with how many lunchboxes are in the
 * basket. It floats above the content, like the toolbar: the views leave room for it at the bottom.
 */
export function BasketButton() {
  const pathname = usePathname().replace(/\/$/, "");
  const { selected } = useSelectedStore();
  const { plan } = useStorePlan(selected);

  if (!selected || !SHOWN_ON.includes(pathname)) return null;
  const count = totalPortions(plan);
  return (
    <Link
      href="/matlador/vecka/"
      transitionTypes={["nav-forward"]}
      className={styles.button}
      aria-label={count > 0 ? `Varukorg, ${count} ${count === 1 ? "matlåda" : "matlådor"}` : "Varukorg"}
    >
      <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 9h18l-1.6 9.1a2 2 0 0 1-2 1.65H6.6a2 2 0 0 1-2-1.65L3 9Z" />
        <path d="M8 9 11 4M16 9l-3-5" />
      </svg>
      {count > 0 && (
        <span className={styles.badge} aria-hidden="true">
          {count}
        </span>
      )}
    </Link>
  );
}
