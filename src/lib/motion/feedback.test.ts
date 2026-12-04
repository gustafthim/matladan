import { afterEach, describe, expect, it, vi } from "vitest";
import { bump, pop, reducedMotion, tick } from "./feedback";

/** The reduced-motion query as the test sets it, and a navigator with or without vibrate. */
function stubPage({ reduced = false, vibrate }: { reduced?: boolean; vibrate?: (ms: number) => boolean } = {}) {
  vi.stubGlobal("window", { matchMedia: (query: string) => ({ matches: reduced && query.includes("reduce") }) });
  vi.stubGlobal("navigator", vibrate ? { vibrate } : {});
}

function element() {
  return { animate: vi.fn() } as unknown as Element & { animate: ReturnType<typeof vi.fn> };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("bump", () => {
  it("lifts the element to the given scale and back", () => {
    stubPage();
    const counted = element();
    bump(counted, 1.18);
    expect(counted.animate).toHaveBeenCalledOnce();
    const [frames, timing] = counted.animate.mock.calls[0];
    expect(frames).toEqual([{ scale: 1 }, { scale: 1.18, offset: 0.35 }, { scale: 1 }]);
    expect(timing.duration).toBeGreaterThan(0);
  });

  it("does nothing under reduced motion, or without an element", () => {
    stubPage({ reduced: true });
    const counted = element();
    bump(counted);
    bump(null);
    expect(counted.animate).not.toHaveBeenCalled();
    expect(reducedMotion()).toBe(true);
  });
});

describe("pop", () => {
  it("grows the element in from smaller", () => {
    stubPage();
    const check = element();
    pop(check);
    const [frames] = check.animate.mock.calls[0];
    expect(frames.at(0).scale).toBeLessThan(1);
    expect(frames.at(-1)).toEqual({ scale: 1, opacity: 1 });
  });

  it("does nothing under reduced motion", () => {
    stubPage({ reduced: true });
    const check = element();
    pop(check);
    expect(check.animate).not.toHaveBeenCalled();
  });
});

describe("tick", () => {
  it("vibrates briefly where the browser can", () => {
    const vibrate = vi.fn(() => true);
    stubPage({ vibrate });
    tick();
    expect(vibrate).toHaveBeenCalledWith(8);
  });

  it("does nothing where it can't, as on iPhone", () => {
    stubPage();
    expect(() => tick()).not.toThrow();
  });
});
