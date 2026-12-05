"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { API_URL } from "@/lib/api";
import { useDemoMode } from "@/lib/demo/mode";
import { failureOf, friendlyCopy, type Failure } from "@/lib/errors";
import { pop } from "@/lib/motion/feedback";
import { asksWhy, CHOICES, counterText, MAX_COMMENT, sendFeedback } from "@/lib/feedback/feedback";
import { viewPart } from "@/lib/viewMoves";
import done from "./Done.module.css";
import { TechnicalDetails } from "./ErrorNotice";
import styles from "./Feedback.module.css";

const DEVELOPER = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/images/utvecklare.svg`;

type Status = { kind: "idle" | "sending" | "sent" } | { kind: "error"; failure: Failure };

/** Whether the klart view asks "Hur gick handlingen?": not without an API (a local demo-only build), nor twice a trip. */
export function asksFeedback(rated: boolean): boolean {
  return Boolean(API_URL) && !rated;
}

/**
 * The klart view's one question, after the design lab's B3 and F4: a speech bubble from the developer leaning in,
 * "Hur gick handlingen?" with Dåligt, Okej and Bra, a comment after the first two, and "Hoppa över". Asked once a
 * shopping trip (`Plan.rated`). `onAnswer` when the answer goes off (the price can show), `onRated` once it is
 * sent, `onSkip` for "Hoppa över", which sends nothing.
 */
export function Feedback({
  chain,
  rated,
  onAnswer,
  onRated,
  onSkip,
}: {
  chain: string;
  rated: boolean;
  onAnswer: () => void;
  onRated: () => void;
  onSkip: () => void;
}) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  if (status.kind === "sent") return <Thanks />;
  if (!asksFeedback(rated)) return null;
  return (
    <Bubble
      chain={chain}
      status={status}
      onStatus={setStatus}
      onAnswer={onAnswer}
      onSent={() => {
        setStatus({ kind: "sent" });
        onRated();
      }}
      onSkip={onSkip}
    />
  );
}

/** Takes the focus from the button that went with the bubble, so a keyboard visitor isn't dropped on the page. */
function Thanks() {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <p ref={ref} role="status" tabIndex={-1} className={styles.thanks} {...viewPart("klart-rating")}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={styles.check}>
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
      Tack!
    </p>
  );
}

function Bubble({
  chain,
  status,
  onStatus,
  onAnswer,
  onSent,
  onSkip,
}: {
  chain: string;
  status: Status;
  onStatus: (status: Status) => void;
  onAnswer: () => void;
  onSent: () => void;
  onSkip: () => void;
}) {
  const titleId = useId();
  const demo = useDemoMode().on;
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const sending = status.kind === "sending";
  const why = rating !== null && asksWhy(rating);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (rating === null || sending) return;
    onAnswer();
    onStatus({ kind: "sending" });
    try {
      await sendFeedback({ rating, comment: why ? comment : "", chain, demo });
      onSent();
    } catch (error) {
      onStatus({ kind: "error", failure: failureOf(error) });
    }
  }

  return (
    <div className={styles.ask} data-tour="rating" {...viewPart("klart-rating")}>
      {/* A static export has no image optimiser; the figure is a small SVG. Decoration: the bubble says it all. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={styles.developer} src={DEVELOPER} alt="" width={180} height={232} draggable={false} />
      <section className={styles.bubble} aria-labelledby={titleId}>
        <h2 id={titleId} className={styles.heading}>
          Hur gick handlingen?
        </h2>
        <form className={styles.form} onSubmit={submit}>
          <Rating value={rating} onChange={setRating} />
          {why && <Comment value={comment} onChange={setComment} />}
          {status.kind === "error" && <SendFailure failure={status.failure} />}
          <div className={rating === null ? styles.row : `${styles.row} ${styles.spread}`}>
            <button type="button" className={styles.skip} onClick={() => sending || onSkip()}>
              Hoppa över
            </button>
            {/* One button throughout, so the focus stays on it from "Skicka" to "Försök igen". */}
            {rating !== null && (
              <button type="submit" className={`${done.primary} ${styles.send}`} aria-disabled={sending || undefined}>
                {sending ? "Skickar…" : status.kind === "error" ? "Försök igen" : "Skicka"}
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}

/** The form's own small notice: a friendly line as the alert, the technical message closed under it. */
function SendFailure({ failure }: { failure: Failure }) {
  const { heading, text } = friendlyCopy("feedback", failure.cause);
  return (
    <div className={styles.error}>
      <div role="alert">
        <p className={styles.errorHeading}>{heading}</p>
        <p>{text}</p>
      </div>
      <TechnicalDetails technical={failure.technical} />
    </div>
  );
}

/** Three native radios, so arrow keys move between them, each its word on a big face. Choosing sends nothing yet. */
function Rating({ value, onChange }: { value: number | null; onChange: (rating: number) => void }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label="Betyg" className={styles.rating}>
      {CHOICES.map(({ label, rating }) => (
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
            className={styles.radio}
          />
          <span className={styles.face}>{label}</span>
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
      <input
        type="text"
        className={styles.input}
        aria-label="Kommentar"
        aria-describedby={counter ? counterId : undefined}
        placeholder="Vad kunde vara bättre?"
        maxLength={MAX_COMMENT}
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
