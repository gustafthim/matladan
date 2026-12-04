import { expect, type Locator, type Page } from "@playwright/test";

declare global {
  interface Document {
    /** The view transition running now, or null. TypeScript's DOM types don't have it yet. */
    readonly activeViewTransition?: ViewTransition | null;
  }
}

/**
 * Waits for the running view transition, and any other animation that ends (an endless one never does).
 * Measure the layout or start the next navigation after it. Mid-slide the page is still moving, and on a
 * slow CI machine WebKit never finished a navigation started while the previous one was still running.
 */
export async function transitionsDone(page: Page): Promise<void> {
  await page.evaluate(async () => {
    // A view transition that has updated the page but not yet started its animations is in no list of
    // animations, and the new view's heading is already there: wait for the transition itself first.
    // `finished` rejects only when the update failed, and then it is over too.
    await document.activeViewTransition?.finished.catch(() => undefined);
    await Promise.all(
      document
        .getAnimations()
        // A finished one needs no wait, and WebKit can crash the page on the `finished` promise of a view
        // transition's pseudo-element animation that outlived its transition (seen under reduced motion).
        .filter((animation) => animation.playState !== "finished")
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        // Scrolling cancels some animations, which rejects `finished`: a cancelled animation is done too.
        .map((animation) => animation.finished.catch(() => undefined)),
    );
  });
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

/**
 * Searches the store picker and picks a result. Typed before React has hydrated the page, the text is lost: the
 * controlled search box is reset to empty and no result comes. So it types again until the result is there,
 * which an iPhone under a full run's load needed.
 */
export async function pickStore(page: Page, query: string, name: RegExp): Promise<void> {
  const search = page.getByLabel("Sök på butik, ort eller postnummer");
  const result = page.getByRole("button", { name });
  await expect(async () => {
    await search.fill(query);
    await expect(result).toBeVisible({ timeout: 1000 });
  }).toPass();
  await result.click();
}
