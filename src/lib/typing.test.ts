import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startTyping, staticPlaceholder, TYPING_TIMING, typingFrames, type TypingEnv, type TypingHint } from "./typing";

const hint: TypingHint = { prefix: "t.ex. ", resting: "Ab", examples: ["Cd", "Ef"] };
const { type, hold, erase, gap } = TYPING_TIMING;

function take<T>(iterator: Iterator<T>, count: number): T[] {
  const values: T[] = [];
  for (let next = iterator.next(); !next.done && values.length < count; next = iterator.next()) values.push(next.value);
  return values;
}

/** The page's visibility and the reduced-motion query, both switchable from a test. */
function fakeEnv({ reduced = false } = {}) {
  const document = Object.assign(new EventTarget(), { hidden: false });
  const reducedMotion = Object.assign(new EventTarget(), { matches: reduced });
  const env = { document, reducedMotion } as unknown as TypingEnv;
  return {
    env,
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

describe("typingFrames", () => {
  it("deletes the static placeholder, then types and deletes each example in turn, round and round", () => {
    expect(take(typingFrames(hint), 15)).toEqual([
      { text: "t.ex. A", wait: hold },
      { text: "t.ex. ", wait: erase },
      { text: "t.ex. C", wait: gap },
      { text: "t.ex. Cd", wait: type },
      { text: "t.ex. C", wait: hold },
      { text: "t.ex. ", wait: erase },
      { text: "t.ex. E", wait: gap },
      { text: "t.ex. Ef", wait: type },
      { text: "t.ex. E", wait: hold },
      { text: "t.ex. ", wait: erase },
      { text: "t.ex. C", wait: gap },
      { text: "t.ex. Cd", wait: type },
      { text: "t.ex. C", wait: hold },
      { text: "t.ex. ", wait: erase },
      { text: "t.ex. E", wait: gap },
    ]);
  });

  it("types whole letters, å, ä and ö included", () => {
    const texts = take(typingFrames({ prefix: "", resting: "", examples: ["Hörnå"] }), 5).map((frame) => frame.text);
    expect(texts).toEqual(["H", "Hö", "Hör", "Hörn", "Hörnå"]);
  });

  it("yields nothing without an example to type", () => {
    expect(take(typingFrames({ prefix: "t.ex. ", resting: "Ab", examples: [] }), 3)).toEqual([]);
    expect(take(typingFrames({ prefix: "t.ex. ", resting: "Ab", examples: [""] }), 3)).toEqual([]);
  });

  it("keeps to the brief's calm pace", () => {
    expect(type).toBeGreaterThanOrEqual(70);
    expect(type).toBeLessThanOrEqual(90);
    expect(hold).toBe(1600);
    expect(erase).toBeLessThan(type);
  });
});

describe("startTyping", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds the static placeholder, then shows one frame per timer", () => {
    const show = vi.fn();
    startTyping(hint, show, fakeEnv().env);

    vi.advanceTimersByTime(hold - 1);
    expect(show).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(show).toHaveBeenLastCalledWith("t.ex. A");
    vi.advanceTimersByTime(erase);
    expect(show).toHaveBeenLastCalledWith("t.ex. ");
    vi.advanceTimersByTime(gap);
    expect(show).toHaveBeenLastCalledWith("t.ex. C");
    vi.advanceTimersByTime(type);
    expect(show).toHaveBeenLastCalledWith("t.ex. Cd");
    expect(show).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("stops for good: clears its timer, shows the static placeholder and ignores later events", () => {
    const show = vi.fn();
    const { env, hide } = fakeEnv();
    const stop = startTyping(hint, show, env);
    vi.advanceTimersByTime(hold);

    stop();
    expect(show).toHaveBeenLastCalledWith(null);
    expect(vi.getTimerCount()).toBe(0);

    hide(true);
    hide(false);
    stop();
    vi.advanceTimersByTime(10_000);
    expect(show).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("removes its listeners when stopped", () => {
    const { env } = fakeEnv();
    const removeVisibility = vi.spyOn(env.document, "removeEventListener");
    const removeMotion = vi.spyOn(env.reducedMotion, "removeEventListener");

    startTyping(hint, vi.fn(), env)();
    expect(removeVisibility).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    expect(removeMotion).toHaveBeenCalledWith("change", expect.any(Function));
  });

  it("never starts under reduced motion", () => {
    const show = vi.fn();
    startTyping(hint, show, fakeEnv({ reduced: true }).env);

    vi.advanceTimersByTime(10_000);
    expect(show).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops when reduced motion is turned on while it types", () => {
    const show = vi.fn();
    const { env, reduceMotion } = fakeEnv();
    startTyping(hint, show, env);
    vi.advanceTimersByTime(hold);

    reduceMotion();
    expect(show).toHaveBeenLastCalledWith(null);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("waits while the page is hidden and goes on from the same frame when it is back", () => {
    const show = vi.fn();
    const { env, hide } = fakeEnv();
    startTyping(hint, show, env);
    vi.advanceTimersByTime(hold);
    expect(show).toHaveBeenLastCalledWith("t.ex. A");

    hide(true);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(show).toHaveBeenCalledTimes(1);

    hide(false);
    hide(false);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(erase);
    expect(show).toHaveBeenLastCalledWith("t.ex. ");
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("does not start a timer while the page is hidden from the start", () => {
    const show = vi.fn();
    const { env, hide } = fakeEnv();
    hide(true);
    startTyping(hint, show, env);
    expect(vi.getTimerCount()).toBe(0);

    hide(false);
    vi.advanceTimersByTime(hold);
    expect(show).toHaveBeenLastCalledWith("t.ex. A");
  });
});

describe("staticPlaceholder", () => {
  it("is the prefix and the resting words", () => {
    expect(staticPlaceholder({ prefix: "t.ex. ", resting: "Uppsala eller Willys", examples: [] })).toBe(
      "t.ex. Uppsala eller Willys",
    );
  });
});
