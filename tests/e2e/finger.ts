import { expect, type CDPSession, type Locator, type Page, type TestInfo } from "@playwright/test";

/** A finger's frame: the time between two touch moves. */
const FRAME_MS = 16;
/** How long a tapping finger touches the screen. */
const TAP_MS = 80;
/**
 * How long a swiping finger rests before it lifts. Lifted while moving, the swipe starts a fling that headless
 * Chromium never ends, and the next tap only stopped the fling.
 */
const STOP_MS = 150;

interface Point {
  x: number;
  y: number;
}

/**
 * A real finger on a phone: touch events sent to Chromium through the DevTools protocol, as the screen sends them,
 * so the page's own scrolling, `touch-action`, `pointercancel` and a drag's scrolling all take part. Playwright's
 * `click` is a mouse, and a dispatched pointer event moves nothing. WebKit takes no touch moves from Playwright:
 * there `gestures` is false, `tap` is Playwright's tap, and a test makes the gesture another way.
 */
export interface Finger {
  /** Whether holds, drags and swipes are real: Chromium on a touch screen. */
  gestures: boolean;
  tap(target: Locator): Promise<void>;
  /** Holds `from` for `holdMs`, then moves at a finger's pace to `to` and lifts. */
  drag(from: Locator, to: Locator, options?: { holdMs?: number }): Promise<void>;
  /** Swipes the element sideways, from near one edge across most of its width. */
  swipe(target: Locator, way: "left" | "right"): Promise<void>;
}

export async function finger(page: Page, testInfo: TestInfo): Promise<Finger> {
  const touchScreen = testInfo.project.use.hasTouch === true;
  const chromium = page.context().browser()?.browserType().name() === "chromium";
  if (!touchScreen || !chromium) {
    const fail = async () => {
      throw new Error("No touch gestures in this browser: check `gestures` first.");
    };
    return { gestures: false, tap: (target) => (touchScreen ? target.tap() : target.click()), drag: fail, swipe: fail };
  }
  const cdp = await page.context().newCDPSession(page);
  return {
    gestures: true,
    async tap(target) {
      const at = await middleOf(target);
      await expectReachable(target, at);
      await touch(cdp, "touchStart", at);
      // A finger rests a moment: a touch that ends at once was now and then no tap to Chromium.
      await page.waitForTimeout(TAP_MS);
      await touch(cdp, "touchEnd");
    },
    async drag(from, to, { holdMs = 450 } = {}) {
      const start = await middleOf(from);
      // Where the target is when the finger goes down: if the page scrolls it away meanwhile, the drop misses.
      const end = await centre(to);
      await touch(cdp, "touchStart", start);
      await page.waitForTimeout(holdMs);
      for (let step = 1; step <= 20; step++) {
        await touch(cdp, "touchMove", between(start, end, step / 20));
        await page.waitForTimeout(FRAME_MS);
      }
      await touch(cdp, "touchEnd");
    },
    async swipe(target, way) {
      const box = (await target.boundingBox())!;
      const y = box.y + Math.min(28, box.height / 2);
      const start = { x: way === "right" ? box.x + 30 : box.x + box.width - 30, y };
      const end = { x: start.x + (way === "right" ? 1 : -1) * box.width * 0.7, y };
      await touch(cdp, "touchStart", start);
      for (let step = 1; step <= 12; step++) {
        await touch(cdp, "touchMove", between(start, end, step / 12));
        await page.waitForTimeout(FRAME_MS);
      }
      await page.waitForTimeout(STOP_MS);
      await touch(cdp, "touchEnd");
    },
  };
}

/** The element's middle on screen, scrolled into view first as a visitor would. */
async function middleOf(target: Locator): Promise<Point> {
  await target.scrollIntoViewIfNeeded();
  await expect(target).toBeVisible();
  return centre(target);
}

/** What a finger at this point touches is the element: no bubble, bar or tint lies over it. */
async function expectReachable(target: Locator, at: Point) {
  const hit = await target.evaluate((element, { x, y }) => {
    const top = document.elementFromPoint(x, y);
    return top && element.contains(top) ? null : (top?.outerHTML.slice(0, 120) ?? "nothing");
  }, at);
  expect(hit, "what lies over the element a finger taps").toBeNull();
}

async function centre(target: Locator): Promise<Point> {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function between(from: Point, to: Point, share: number): Point {
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

async function touch(cdp: CDPSession, type: "touchStart" | "touchMove" | "touchEnd", at?: Point) {
  await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at.x, y: at.y, id: 1 }] : [] });
}
