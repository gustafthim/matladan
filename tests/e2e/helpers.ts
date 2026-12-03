import type { Locator, Page } from "@playwright/test";

/**
 * Waits for the running view transition, and any other animation that ends (an endless one never does).
 * Measure the layout or start the next navigation after it. Mid-slide the page is still moving, and on a
 * slow CI machine WebKit never finished a navigation started while the previous one was still running.
 */
export async function transitionsDone(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        // A finished one needs no wait, and WebKit can crash the page on the `finished` promise of a view
        // transition's pseudo-element animation that outlived its transition (seen under reduced motion).
        .filter((animation) => animation.playState !== "finished")
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        // Scrolling cancels some animations, which rejects `finished`: a cancelled animation is done too.
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
}

/** A tab of the tab bar, by its label: "Matlådor", "Veckan", "Handla" or "Laga". */
export function tab(page: Page, label: string): Locator {
  return page.getByRole("navigation", { name: "Flikar" }).getByRole("link", { name: new RegExp(`^${label}`) });
}

/**
 * The tour as a visitor who has seen it all leaves it (src/lib/tour/useTour.ts), so it stays out of the way of
 * every other test. playwright.config.ts seeds it for each test; tour.spec.ts starts from nothing instead.
 */
export const TOUR_DONE = [
  { name: "matladan:tour:v1", value: "done" },
  { name: "matladan:tour:intros:v1", value: JSON.stringify({ handla: "done", laga: "done" }) },
];
