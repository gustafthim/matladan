"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { API_URL } from "@/lib/api";
import { useDemoMode } from "@/lib/demo/mode";
import { pop } from "@/lib/motion/feedback";
import { counterText, FeedbackError, MAX_COMMENT, RATINGS, sendFeedback } from "@/lib/feedback/feedback";
import { useFeedbackSent } from "@/lib/feedback/useFeedbackSent";
import done from "./Done.module.css";
import styles from "./Feedback.module.css";

type Status = { kind: "idle" | "sending" | "sent" } | { kind: "error"; message: string };

/**
 * The klart view's one question: how the shopping went, 1 to 5, and an optional comment, once a week. Gone
 * when the app has no API (a local demo-only build) or the visitor already answered this week.
 */
export function Feedback({ chain }: { chain: string }) {
  const { sent, markSent } = useFeedbackSent();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  if (!API_URL) return null;
  if (status.kind === "sent") return <Thanks />;
  if (sent) return null;
  return (
    <FeedbackCard
      chain={chain}
      status={status}
      onStatus={setStatus}
      onSent={() => {
        setStatus({ kind: "sent" });
        markSent();
      }}
    />
  );
}

/** Takes the focus from the button that went with the card, so a keyboard visitor isn't dropped on the page. */
function Thanks() {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <p ref={ref} role="status" tabIndex={-1} className={styles.thanks}>
      Tack!
    </p>
  );
}

function FeedbackCard({
  chain,
  status,
  onStatus,
  onSent,
}: {
  chain: string;
  status: Status;
  onStatus: (status: Status) => void;
  onSent: () => void;
}) {
  const titleId = useId();
  const demo = useDemoMode().on;
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const sending = status.kind === "sending";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (rating === null || sending) return;
    onStatus({ kind: "sending" });
    try {
      await sendFeedback({ rating, comment, chain, demo });
      onSent();
    } catch (error) {
      onStatus({ kind: "error", message: error instanceof FeedbackError ? error.message : "" });
    }
  }

  return (
    <section className={done.card} aria-labelledby={titleId}>
      <h2 id={titleId} className={done.heading}>
        Hur gick handlingen?
      </h2>
      <form className={styles.form} onSubmit={submit}>
        <Rating labelledBy={titleId} value={rating} onChange={setRating} />
        <Comment value={comment} onChange={setComment} />
        {status.kind === "error" && (
          <p role="alert" className={styles.error}>
            Kunde inte skicka. {status.message}
          </p>
        )}
        {/* One button throughout, so the focus stays on it from "Skicka" to "Försök igen". */}
        <button
          type="submit"
          className={done.primary}
          disabled={rating === null}
          aria-disabled={sending || undefined}
        >
          {sending ? "Skickar…" : status.kind === "error" ? "Försök igen" : "Skicka"}
        </button>
      </form>
    </section>
  );
}

/** Five native radios, so arrow keys move between them; each is a big digit, named "3 av 5". */
function Rating({
  labelledBy,
  value,
  onChange,
}: {
  labelledBy: string;
  value: number | null;
  onChange: (rating: number) => void;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={styles.rating}>
      {RATINGS.map((rating) => (
        <label key={rating} className={styles.choice}>
          <input
            type="radio"
            name={name}
            value={rating}
            checked={value === rating}
            onChange={(event) => {
              onChange(rating);
              pop(event.currentTarget.nextElementSibling);
            }}
            aria-label={`${rating} av ${RATINGS.length}`}
            className={styles.radio}
          />
          <span className={styles.digit} aria-hidden="true">
            {rating}
          </span>
        </label>
      ))}
    </div>
  );
}

function Comment({ value, onChange }: { value: string; onChange: (comment: string) => void }) {
  const counterId = useId();
  const counter = counterText(value.length);
  return (
    <div className={styles.comment}>
      <textarea
        className={styles.textarea}
        aria-label="Kommentar"
        aria-describedby={counter ? counterId : undefined}
        placeholder="Något vi kan göra bättre?"
        maxLength={MAX_COMMENT}
        rows={3}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {/* Always there, so a screen reader hears the count when it appears. */}
      <p id={counterId} className={styles.counter} aria-live="polite">
        {counter}
      </p>
    </div>
  );
}
