/**
 * Which notes lie on the landing's table, and when one leaves for the next. Pure timing and a single timer
 * chain, as `src/lib/typing.ts`; the React side is `src/components/DishNotes.tsx`.
 */

/** What the table shows: a dish per slot, how often each slot has changed, and the slot on its way out. */
export interface RotationView {
  /** Indexes into the dishes, one per slot. */
  shown: readonly number[];
  /** Per slot, how many times it has changed: a new number is a new note, so it comes in again. */
  changes: readonly number[];
  leaving: number | null;
}

/** Milliseconds: the base wait between two changes, and how long a note takes to leave. */
export interface RotationTiming {
  wait: number;
  leave: number;
}

export const ROTATION_TIMING: RotationTiming = { wait: 5500, leave: 380 };

/** The waits, as shares of the base: uneven, so the table never ticks like a clock. */
const RHYTHM = [1, 0.8, 1.25, 0.9, 1.15, 0.75, 1.05];
/** Three slots in the order they change: never the same one twice in a row, never a round of all in turn. */
const ORDER = [0, 2, 1, 2, 0, 1];

export function firstView(slots: number): RotationView {
  return {
    shown: Array.from({ length: slots }, (_, slot) => slot),
    changes: Array.from({ length: slots }, () => 0),
    leaving: null,
  };
}

/** The slot that changes at the given step. */
export function slotAt(step: number, slots: number): number {
  return ORDER[step % ORDER.length] % slots;
}

/** How long to wait before the change at the given step. */
export function waitAt(step: number, timing: RotationTiming = ROTATION_TIMING): number {
  return Math.round(timing.wait * RHYTHM[step % RHYTHM.length]);
}

/** The first dish from `from` on, round the list, that isn't on the table already. */
export function nextDish(shown: readonly number[], from: number, total: number): number {
  for (let offset = 0; offset < total; offset++) {
    const dish = (from + offset) % total;
    if (!shown.includes(dish)) return dish;
  }
  return from % total;
}

/** The view with `dish` in `slot`, as a new note. */
export function placed(view: RotationView, slot: number, dish: number): RotationView {
  return {
    shown: view.shown.map((shown, i) => (i === slot ? dish : shown)),
    changes: view.changes.map((changes, i) => (i === slot ? changes + 1 : changes)),
    leaving: null,
  };
}

/** What the rotation listens to: the page's visibility, the reduced-motion setting and whether to hold. */
export interface RotationEnv {
  document: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
  reducedMotion: Pick<MediaQueryList, "matches" | "addEventListener" | "removeEventListener">;
  /** True while nothing may change: paused, or the visitor is in the search. Asked when a change is due. */
  held: () => boolean;
}

/**
 * Changes one note at a time through `show`: the slot's note leaves, then the next dish comes in its place.
 * A change due while `held()` waits a round. It waits while the page is hidden, never starts under reduced
 * motion, and stops if that is turned on. The returned `stop` is final and clears the timer and the listeners.
 */
export function startRotation(
  slots: number,
  total: number,
  show: (view: RotationView) => void,
  env: RotationEnv,
  timing: RotationTiming = ROTATION_TIMING,
): () => void {
  if (env.reducedMotion.matches || slots < 1 || total <= slots) return () => {};

  let view = firstView(slots);
  let step = 0;
  let next = slots;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const later = (run: () => void, wait: number) => {
    timer = setTimeout(() => {
      timer = undefined;
      run();
    }, wait);
  };

  const schedule = () => {
    if (stopped || env.document.hidden) return;
    later(due, waitAt(step, timing));
  };

  const due = () => {
    if (env.held()) return schedule();
    const slot = slotAt(step, slots);
    step++;
    view = { ...view, leaving: slot };
    show(view);
    later(arrive, timing.leave);
  };

  const arrive = () => {
    if (view.leaving === null) return;
    const dish = nextDish(view.shown, next, total);
    next = dish + 1;
    view = placed(view, view.leaving, dish);
    show(view);
    schedule();
  };

  const onVisibility = () => {
    if (env.document.hidden) {
      clearTimeout(timer);
      timer = undefined;
    } else if (timer === undefined) {
      // A note that was leaving when the page was hidden comes back as the next one.
      if (view.leaving !== null) arrive();
      else schedule();
    }
  };

  const onMotion = () => {
    if (env.reducedMotion.matches) stop();
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    env.document.removeEventListener("visibilitychange", onVisibility);
    env.reducedMotion.removeEventListener("change", onMotion);
    if (view.leaving !== null) {
      view = { ...view, leaving: null };
      show(view);
    }
  };

  env.document.addEventListener("visibilitychange", onVisibility);
  env.reducedMotion.addEventListener("change", onMotion);
  schedule();
  return stop;
}
