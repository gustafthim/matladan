import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DISHES } from "./dishes";
import {
  firstView,
  nextDish,
  placed,
  ROTATION_TIMING,
  slotAt,
  startRotation,
  waitAt,
  type RotationEnv,
  type RotationView,
} from "./rotation";

const { wait, leave } = ROTATION_TIMING;

/** The page's visibility, the reduced-motion query and the hold, all switchable from a test. */
function fakeEnv({ reduced = false } = {}) {
  const document = Object.assign(new EventTarget(), { hidden: false });
  const reducedMotion = Object.assign(new EventTarget(), { matches: reduced });
  let held = false;
  const env = { document, reducedMotion, held: () => held } as unknown as RotationEnv;
  return {
    env,
    hold(on: boolean) {
      held = on;
    },
    hide(hidden: boolean) {
      document.hidden = hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    },
    reduceMotion() {
      reducedMotion.matches = true;
      reducedMotion.dispatchEvent(new Event("change"));
    },
  };
}

describe("the dishes", () => {
  it("never name a price: the landing promises no offer", () => {
    for (const dish of DISHES) expect(`${dish.hint} ${dish.dish}`).not.toMatch(/\d|kr\b|:-/);
  });

  it("are all different", () => {
    expect(new Set(DISHES.map((dish) => dish.dish)).size).toBe(DISHES.length);
  });
});

describe("the rotation's steps", () => {
  it("starts with the first dishes, one per slot, none leaving", () => {
    expect(firstView(3)).toEqual({ shown: [0, 1, 2], changes: [0, 0, 0], leaving: null });
  });

  it("never changes the same slot twice in a row", () => {
    for (let step = 0; step < 30; step++) expect(slotAt(step + 1, 3)).not.toBe(slotAt(step, 3));
  });

  it("waits unevenly around the base wait", () => {
    const waits = Array.from({ length: 7 }, (_, step) => waitAt(step));
    expect(new Set(waits).size).toBe(7);
    for (const w of waits) expect(w).toBeGreaterThanOrEqual(wait * 0.75);
    expect(waitAt(7)).toBe(waitAt(0));
  });

  it("brings the next dish that isn't on the table, round the list", () => {
    expect(nextDish([0, 1, 2], 3, 16)).toBe(3);
    expect(nextDish([3, 4, 2], 3, 16)).toBe(5);
    expect(nextDish([0, 1, 15], 15, 16)).toBe(2);
  });

  it("places a dish as a new note in its slot", () => {
    const view: RotationView = { shown: [0, 1, 2], changes: [0, 0, 0], leaving: 1 };
    expect(placed(view, 1, 7)).toEqual({ shown: [0, 7, 2], changes: [0, 1, 0], leaving: null });
  });
});

describe("startRotation", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("takes one note away and then brings the next in its place, again and again", () => {
    const show = vi.fn();
    startRotation(3, 16, show, fakeEnv().env);

    vi.advanceTimersByTime(waitAt(0) - 1);
    expect(show).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(show).toHaveBeenLastCalledWith({ shown: [0, 1, 2], changes: [0, 0, 0], leaving: 0 });
    vi.advanceTimersByTime(leave);
    expect(show).toHaveBeenLastCalledWith({ shown: [3, 1, 2], changes: [1, 0, 0], leaving: null });

    vi.advanceTimersByTime(waitAt(1) + leave);
    expect(show).toHaveBeenLastCalledWith({ shown: [3, 1, 4], changes: [1, 0, 1], leaving: null });
  });

  it("lets a change due while held wait a round", () => {
    const show = vi.fn();
    const fake = fakeEnv();
    startRotation(3, 16, show, fake.env);

    fake.hold(true);
    vi.advanceTimersByTime(waitAt(0) * 3);
    expect(show).not.toHaveBeenCalled();

    fake.hold(false);
    vi.advanceTimersByTime(waitAt(0) + leave);
    expect(show).toHaveBeenLastCalledWith({ shown: [3, 1, 2], changes: [1, 0, 0], leaving: null });
  });

  it("waits while the page is hidden and finishes a leaving note when it is back", () => {
    const show = vi.fn();
    const fake = fakeEnv();
    startRotation(3, 16, show, fake.env);

    vi.advanceTimersByTime(waitAt(0));
    fake.hide(true);
    vi.advanceTimersByTime(wait * 10);
    expect(show).toHaveBeenCalledTimes(1);

    fake.hide(false);
    expect(show).toHaveBeenLastCalledWith({ shown: [3, 1, 2], changes: [1, 0, 0], leaving: null });
  });

  it("never starts under reduced motion, and stops when it is turned on", () => {
    const still = vi.fn();
    startRotation(3, 16, still, fakeEnv({ reduced: true }).env);
    vi.advanceTimersByTime(wait * 10);
    expect(still).not.toHaveBeenCalled();

    const show = vi.fn();
    const fake = fakeEnv();
    startRotation(3, 16, show, fake.env);
    vi.advanceTimersByTime(waitAt(0));
    fake.reduceMotion();
    expect(show).toHaveBeenLastCalledWith({ shown: [0, 1, 2], changes: [0, 0, 0], leaving: null });
    vi.advanceTimersByTime(wait * 10);
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("stops for good, its timer and listeners cleared", () => {
    const show = vi.fn();
    const fake = fakeEnv();
    const stop = startRotation(3, 16, show, fake.env);
    stop();
    fake.hide(true);
    fake.hide(false);
    vi.advanceTimersByTime(wait * 10);
    expect(show).not.toHaveBeenCalled();
  });
});
