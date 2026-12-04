import { describe, expect, it, vi } from "vitest";
import { BUILD_HEADER, RELOADED_FOR_KEY, checkBuild } from "./api";

function served(build?: string) {
  return { headers: new Headers(build ? { [BUILD_HEADER]: build } : {}) };
}

function memory() {
  const items = new Map<string, string>();
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
}

describe("checkBuild", () => {
  it("reloads once when the API runs another build than the app", () => {
    const reload = vi.fn();
    const storage = memory();
    checkBuild(served("b2"), { build: "a1", storage, reload });
    checkBuild(served("b2"), { build: "a1", storage, reload });
    expect(reload).toHaveBeenCalledOnce();
    expect(storage.getItem(RELOADED_FOR_KEY)).toBe("b2");
  });

  it("reloads again for a newer build still", () => {
    const reload = vi.fn();
    const storage = memory();
    checkBuild(served("b2"), { build: "a1", storage, reload });
    checkBuild(served("c3"), { build: "a1", storage, reload });
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does nothing for the same build, an API that names none, or an app built without one", () => {
    const reload = vi.fn();
    checkBuild(served("a1"), { build: "a1", storage: memory(), reload });
    checkBuild(served(), { build: "a1", storage: memory(), reload });
    checkBuild(served("b2"), { build: "", storage: memory(), reload });
    expect(reload).not.toHaveBeenCalled();
  });
});
