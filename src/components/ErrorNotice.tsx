import { friendlyCopy, type Failure, type FailureSurface } from "@/lib/errors";
import { dishSources } from "./DishIcon";
import styles from "./ErrorNotice.module.css";

interface ErrorNoticeProps {
  /** What failed, for the friendly text. */
  surface: FailureSurface;
  failure: Failure;
  onRetry: () => void;
  /** For the landing, which never scrolls: the pot beside the text, and the technical message over the card. */
  compact?: boolean;
}

/**
 * Every view's failure, in one place: the tipped-over pot, a friendly heading and line that say what failed and
 * why without a status code, "Försök igen", and the technical message in a closed <details> for whoever wants it.
 * Only the friendly part is an alert, so a screen reader announces that and not the technical text.
 */
export function ErrorNotice({ surface, failure, onRetry, compact = false }: ErrorNoticeProps) {
  const { heading, text } = friendlyCopy(surface, failure.cause);
  return (
    <div className={compact ? `${styles.notice} ${styles.compact}` : styles.notice} data-testid="error-notice">
      {/* A static export has no image optimiser: the files are already sized, in webp. Decoration only. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={styles.art}
        {...dishSources("fel")}
        sizes={compact ? "80px" : "(min-width: 601px) 156px, 116px"}
        width={160}
        height={160}
        alt=""
        decoding="async"
        draggable={false}
      />
      <div role="alert" className={styles.friendly}>
        <p className={styles.heading}>{heading}</p>
        <p>{text}</p>
      </div>
      <button type="button" className={styles.retry} onClick={onRetry}>
        Försök igen
      </button>
      <TechnicalDetails technical={failure.technical} scrolls={compact} />
    </div>
  );
}

/**
 * The technical message (status, code, the API's message), closed by default, to read, select and copy. Where it
 * `scrolls` on its own, it takes the focus too, so a keyboard can scroll it.
 */
export function TechnicalDetails({ technical, scrolls = false }: { technical: string; scrolls?: boolean }) {
  return (
    <details className={styles.details}>
      <summary className={styles.summary}>Visa tekniskt fel</summary>
      <p className={styles.technical} tabIndex={scrolls ? 0 : undefined}>
        {technical}
      </p>
    </details>
  );
}
