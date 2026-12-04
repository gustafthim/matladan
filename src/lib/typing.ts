/**
 * A placeholder that types itself: it deletes back to its prefix and types one example after the other, so a
 * visitor sees what the field takes. Pure timing and a single timer chain; the React side is
 * `useTypingPlaceholder.ts`.
 */

/** The static placeholder is `prefix + resting`; the typing cycles through `examples` after the prefix. */
export interface TypingHint {
  prefix: string;
  resting: string;
  examples: readonly string[];
}

/** Milliseconds per typed letter, on a whole word, per deleted letter, and on the bare prefix. */
export interface TypingTiming {
  type: number;
  hold: number;
  erase: number;
  gap: number;
}

/** Calm: a letter every 80 ms, 1.6 s on the whole word, deleted twice as fast, a breath before the next. */
export const TYPING_TIMING: TypingTiming = { type: 80, hold: 1600, erase: 40, gap: 400 };

/** One step of the typing: `text` shows `wait` milliseconds after the step before it. */
export interface TypingFrame {
  text: string;
  wait: number;
}

export function staticPlaceholder(hint: TypingHint): string {
  return hint.prefix + hint.resting;
}

/**
 * The frames after the static placeholder, which is already showing: delete it back to the prefix, type the
 * first example, hold, delete, type the next, and round again. Nothing at all without a non-empty example.
 */
export function* typingFrames(hint: TypingHint, timing: TypingTiming = TYPING_TIMING): Generator<TypingFrame, void> {
  const examples = hint.examples.filter(Boolean);
  if (examples.length === 0) return;

  let word = Array.from(hint.resting);
  let wait = timing.hold;
  for (let next = 0; ; next = (next + 1) % examples.length) {
    for (let length = word.length - 1; length >= 0; length--) {
      yield { text: hint.prefix + word.slice(0, length).join(""), wait };
      wait = timing.erase;
    }
    wait = timing.gap;
    word = Array.from(examples[next]);
    for (let length = 1; length <= word.length; length++) {
      yield { text: hint.prefix + word.slice(0, length).join(""), wait };
      wait = timing.type;
    }
    wait = timing.hold;
  }
}

/** What the typing listens to: the page's visibility and the reduced-motion setting. */
export interface TypingEnv {
  document: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
  reducedMotion: Pick<MediaQueryList, "matches" | "addEventListener" | "removeEventListener">;
}

/**
 * Shows the frames one by one through `show`, on one timer at a time. It waits while the page is hidden and
 * picks up where it was when it is back. It never starts under reduced motion, and stops if that is turned on.
 * The returned `stop` is final: it clears the timer and the listeners, and shows `null` (the static placeholder).
 */
export function startTyping(
  hint: TypingHint,
  show: (text: string | null) => void,
  env: TypingEnv,
  timing: TypingTiming = TYPING_TIMING,
): () => void {
  if (env.reducedMotion.matches) return () => {};

  const frames = typingFrames(hint, timing);
  let pending = frames.next();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const schedule = () => {
    const frame = pending;
    if (stopped || frame.done || env.document.hidden) return;
    timer = setTimeout(() => {
      timer = undefined;
      show(frame.value.text);
      pending = frames.next();
      schedule();
    }, frame.value.wait);
  };

  const pause = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const onVisibility = () => {
    if (env.document.hidden) pause();
    else if (timer === undefined) schedule();
  };

  const onMotion = () => {
    if (env.reducedMotion.matches) stop();
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    pause();
    env.document.removeEventListener("visibilitychange", onVisibility);
    env.reducedMotion.removeEventListener("change", onMotion);
    show(null);
  };

  env.document.addEventListener("visibilitychange", onVisibility);
  env.reducedMotion.addEventListener("change", onMotion);
  schedule();
  return stop;
}
