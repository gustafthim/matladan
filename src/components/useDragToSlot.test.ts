import { describe, expect, it } from "vitest";
import { scrollSpeed } from "./useDragToSlot";

describe("scrolling the week under a dragged lunchbox", () => {
  const stacksTop = 600;

  it("stays still just above the stacks while the lunchbox is still on its way up from them", () => {
    expect(scrollSpeed(stacksTop - 10, stacksTop, false)).toBe(0);
  });

  it("scrolls down just above the stacks once the lunchbox has been up among the days", () => {
    expect(scrollSpeed(stacksTop - 10, stacksTop, true)).toBeGreaterThan(0);
  });

  it("scrolls up near the top of the screen either way", () => {
    expect(scrollSpeed(10, stacksTop, false)).toBeLessThan(0);
    expect(scrollSpeed(10, stacksTop, true)).toBeLessThan(0);
  });

  it("stays still among the days", () => {
    expect(scrollSpeed(300, stacksTop, true)).toBe(0);
  });
});
