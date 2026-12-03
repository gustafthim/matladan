import type { ReactNode } from "react";
import styles from "./ExternalLink.module.css";

/**
 * A link that opens in a new tab: a small new-tab icon after the text, and "(öppnas i ny flik)" in its
 * accessible name, so nobody is surprised by the new tab.
 */
export function ExternalLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <svg className={styles.icon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" />
      </svg>
      <span className={styles.visuallyHidden}> (öppnas i ny flik)</span>
    </a>
  );
}
