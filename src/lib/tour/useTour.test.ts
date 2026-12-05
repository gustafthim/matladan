import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A window with a localStorage of its own: just what the tour's storage needs. */
function fakeWindow() {
  const items = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
  return Object.assign(new EventTarget(), { localStorage, items });
}

let win: ReturnType<typeof fakeWindow>;

beforeEach(() => {
  vi.resetModules();
  win = fakeWindow();
  vi.stubGlobal("window", win);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the tour's storage", () => {
  it("starts a visitor who never saw the tour on its first step", async () => {
    const { readProgress } = await import("./useTour");
    expect(readProgress()).toEqual({ main: "store", intros: {} });
  });

  it("keeps the main tour's step and the intros under their own keys", async () => {
    const { readProgress, updateProgress } = await import("./useTour");
    updateProgress(() => ({ main: "fill", intros: { handla: "done" } }));
    expect(win.items.get("matladan:tour:v1")).toBe("fill");
    expect(win.items.get("matladan:tour:intros:v1")).toBe('{"handla":"done"}');
    expect(readProgress()).toEqual({ main: "fill", intros: { handla: "done" } });
  });

  it("writes nothing when nothing changed", async () => {
    const { updateProgress } = await import("./useTour");
    updateProgress((progress) => progress);
    expect(win.items.size).toBe(0);
  });

  it("moves the tour on when a component tells it what the visitor did", async () => {
    win.items.set("matladan:tour:v1", "lunchboxes");
    const { readProgress, tourEvent } = await import("./useTour");
    tourEvent("recipe-opened");
    expect(readProgress().main).toBe("portions");
    tourEvent("recipe-closed");
    expect(readProgress().main).toBe("lunchboxes");
  });

  it("answers each event once, even when the module loads again (a hot reload)", async () => {
    win.items.set("matladan:tour:v1", "mark");
    await import("./useTour");
    vi.resetModules();
    const { readProgress, tourEvent } = await import("./useTour");
    tourEvent("home");
    expect(readProgress().main).toBe("multibuy");
  });
});
