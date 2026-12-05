import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import sharp from "sharp";
import { pickStore, tab, transitionsDone } from "./helpers";

// Runs against the mocked API (scripts/e2e.mjs builds with https://api.e2e.test) and the mock offers of
// src/lib/offers/mock.ts. No request leaves the test.
const RECIPES = "https://api.e2e.test/recipes**";

const wok = {
  id: "r1",
  title: "Kycklingwok",
  url: "https://example.test/recept/1",
  source: "Exempelköket",
  description: null,
  servings: "4 portioner",
  minutes: { prep: null, cook: null, total: 26 },
  rating: null,
  categories: ["Middag"],
  diets: [],
  matchedIngredients: ["kycklingfilé", "broccoli"],
  missingIngredients: ["soja"],
  ingredients: [
    { text: "400 g kycklingfilé", group: null, note: null, optional: false, onSale: ["kycklingfilé"] },
    { text: "1 broccoli", group: null, note: null, optional: false, onSale: ["broccoli"] },
    { text: "2 msk soja", group: null, note: null, optional: false, onSale: [] },
  ],
  steps: [{ text: "Woka allt i fem minuter.", group: null }],
  notes: [],
};

const filler = (n: number) => ({ ...wok, id: `f${n}`, title: `Matlåda ${n}`, ingredients: [], steps: [] });

const TABS = [
  { label: "Matlådor", heading: "Veckans matlådor", path: /\/matlador\/$/ },
  { label: "Veckan", heading: "Planera veckan", path: /\/matlador\/vecka\/$/ },
  { label: "Handla", heading: "Handla", path: /\/matlador\/handla\/$/ },
  { label: "Laga", heading: "Laga", path: /\/matlador\/laga\/$/ },
];

const bar = (page: Page) => page.getByRole("navigation", { name: "Flikar" });
const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });

async function chooseStore(page: Page, recipes: unknown[] = [wok]) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes } }));
  await page.goto("./");
  await pickStore(page, "willys", /Willys Exempelcentrum/);
  await expect(heading(page, "Veckans matlådor")).toBeVisible();
  await expect(ideas(page).first()).toBeVisible();
}

async function openFirstRecipe(page: Page) {
  await transitionsDone(page);
  await ideas(page).first().getByRole("link").click();
  await expect(page.getByRole("dialog").getByRole("group", { name: "Antal matlådor" })).toBeVisible();
}

async function goTo(page: Page, label: string) {
  await transitionsDone(page);
  await tab(page, label).click();
  await expect(heading(page, TABS.find((one) => one.label === label)!.heading)).toBeVisible();
  await transitionsDone(page);
}

test("flikfältet finns på varje vy med en butik, inte på startsidan, och markerar vyn man är på", async ({ page }) => {
  await page.goto("./");
  await expect(bar(page)).toHaveCount(0);

  await chooseStore(page);
  for (const current of [...TABS, TABS[0]]) {
    await goTo(page, current.label);
    await expect(page).toHaveURL(current.path);
    await expect(bar(page).getByRole("link")).toHaveText(TABS.map((one) => one.label));
    await expect(tab(page, current.label)).toHaveAttribute("aria-current", "page");
    await expect(bar(page).locator('[aria-current="page"]')).toHaveCount(1);
  }

  // Every tab is a finger's size.
  for (const link of await bar(page).getByRole("link").all()) {
    const box = (await link.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }

  await page.getByRole("button", { name: "Byt butik" }).click();
  await expect(page.getByLabel("Sök på butik, ort eller postnummer")).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
});

test("flikfältet täcker aldrig innehållet längst ner", async ({ page }) => {
  await chooseStore(page, [wok, ...Array.from({ length: 12 }, (_, i) => filler(i + 2))]);
  await expect(ideas(page)).toHaveCount(10);
  await transitionsDone(page);
  await expectClearAtBottom(page, page.getByRole("button", { name: "Visa fler" }));

  // The recipe drawer is in the top layer: the tab bar stays under it, so nothing in it is ever covered.
  await page.evaluate(() => window.scrollTo(0, 0));
  await openFirstRecipe(page);
  const drawer = page.getByRole("dialog");
  await transitionsDone(page);
  await drawer.evaluate((dialog) => dialog.scrollTo(0, dialog.scrollHeight));
  const original = drawer.getByRole("link", { name: /Originalreceptet/ });
  await expect(original).toBeInViewport();
  const box = (await original.boundingBox())!;
  const onTop = await drawer.evaluate(
    (dialog, { x, y }) => dialog.contains(document.elementFromPoint(x, y)),
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  expect(onTop).toBe(true);
  // Which closes the drawer, and gives Veckan something to show.
  await drawer.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(drawer).toBeHidden();

  await goTo(page, "Veckan");
  await expectClearAtBottom(page, page.getByRole("button", { name: "Töm veckan" }));
  await goTo(page, "Handla");
  await expectClearAtBottom(page, page.getByRole("main").getByRole("listitem").last());
  await goTo(page, "Laga");
  await expectClearAtBottom(page, page.getByRole("list", { name: "Recept att laga" }).getByRole("listitem").last());
});

test("Lägg i varukorgen stänger receptlådan ner i Handla-korgen, som räknar matlådorna", async ({ page }) => {
  await chooseStore(page);
  await openFirstRecipe(page);
  const drawer = page.getByRole("dialog");

  await drawer.getByRole("button", { name: "Lägg i varukorgen" }).click();
  // The basket takes the recipe in once the drawer has landed on it.
  await expect
    .poll(() => page.evaluate(() => document.querySelector("[data-basket]")!.getAnimations().length), {
      intervals: [50],
    })
    .toBeGreaterThan(0);
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).toHaveURL(/\/matlador\/$/);
  // Said outside the dialog, which is gone by then.
  await expect(page.getByRole("status").filter({ hasText: /^\d+ matlådor? i varukorgen$/ })).toHaveCount(1);
  await expect(tab(page, "Handla")).toHaveAccessibleName(/^Handla, \d+ matlådor?$/);
  await expect(tab(page, "Veckan")).toHaveAccessibleName("Veckan");

  // Opened again, the recipe says it is in the basket.
  await openFirstRecipe(page);
  await expect(drawer.getByRole("button", { name: /I varukorgen/ })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  await goTo(page, "Veckan");
  await expect(page.getByRole("region", { name: "Varukorgen" })).toContainText("Kycklingwok");
});

test("en ny vy kommer in under flikfältet, aldrig över det", async ({ page, browserName }) => {
  // Windows WebKit leaves a view transition's layers and fades out of a screenshot, so it can't show this.
  test.skip(browserName === "webkit", "WebKit on Windows doesn't draw view transitions into screenshots");
  await chooseStore(page, [wok, ...Array.from({ length: 12 }, (_, i) => filler(i + 2))]);
  await goTo(page, "Veckan");
  // Two tabs that stay the same, over the list that comes in under them.
  const still = [tab(page, "Handla"), tab(page, "Laga")];

  await freezeNextTransition(page);
  await tab(page, "Matlådor").click();
  await seekTransition(page, 400);
  const during = await Promise.all(still.map((one) => one.screenshot()));
  await seekTransition(page, null);
  await expect(heading(page, "Veckans matlådor")).toBeVisible();
  await transitionsDone(page);
  const after = await Promise.all(still.map((one) => one.screenshot()));

  // Mid-transition the list passes under the bar's glass, as it scrolls under it, so the tabs look as they do
  // once it has settled. Painted over the bar, the list's text and cards would cover them.
  for (const [index, image] of during.entries()) {
    expect(await changedShare(image, after[index])).toBeLessThan(0.03);
  }
});

type Frozen = Window & { frozen?: Promise<boolean> };

/**
 * Pauses every animation of the next view transition, the one the next navigation starts, as soon as they start.
 * `window.frozen` tells whether it did: false when that transition was skipped or over first, or none came.
 */
async function freezeNextTransition(page: Page) {
  await page.evaluate(() => {
    // One still running is not the next one: frozen, its overlay would take the click for good.
    const running = document.activeViewTransition;
    const giveUp = performance.now() + 5000;
    (window as Frozen).frozen = new Promise<boolean>((resolve) => {
      const awaitNext = () => {
        const transition = document.activeViewTransition;
        if (!transition || transition === running) {
          if (performance.now() > giveUp) return resolve(false);
          return requestAnimationFrame(awaitNext);
        }
        transition.finished.then(() => resolve(false));
        transition.ready.then(
          () => {
            for (const animation of document.getAnimations()) {
              const effect = animation.effect as KeyframeEffect | null;
              if (effect?.pseudoElement?.startsWith("::view-transition")) animation.pause();
            }
            resolve(true);
          },
          () => resolve(false),
        );
      };
      awaitNext();
    });
  });
}

/** Moves the frozen view transition to `time` ms after its start, or ends it with `null`. */
async function seekTransition(page: Page, time: number | null) {
  const frozen = await page.evaluate(async (time) => {
    if (!(await (window as Frozen).frozen)) return false;
    for (const animation of document.getAnimations()) {
      const effect = animation.effect as KeyframeEffect | null;
      if (!effect?.pseudoElement?.startsWith("::view-transition")) continue;
      // `play()` would start one that is already past its end over again.
      if (time === null) animation.finish();
      else animation.currentTime = time;
    }
    return true;
  }, time);
  expect(frozen, "the tab switch ran a view transition that could be paused").toBe(true);
  // Two frames, so the seeked state is on screen.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

/**
 * The share of pixels that differ (by more than 24 of 255 in a channel) between two screenshots, softened first:
 * a snapshot can sit a fraction of a pixel off the live bar, which only moves the edges of its glyphs.
 */
async function changedShare(one: Buffer, other: Buffer): Promise<number> {
  const soft = (image: Buffer) => sharp(image).removeAlpha().blur(3).raw().toBuffer();
  const [a, b] = await Promise.all([soft(one), soft(other)]);
  expect(a.length).toBe(b.length);
  let changed = 0;
  for (let i = 0; i < a.length; i += 3) {
    const difference = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    if (difference > 24) changed++;
  }
  return changed / (a.length / 3);
}

/** Scrolled to the end, the content and the footer under it sit wholly above the tab bar. */
async function expectClearAtBottom(page: Page, content: Locator) {
  await transitionsDone(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  // The tabs themselves: on a wider screen the dock, over a see-through strip that takes no taps.
  const tabs = (await bar(page).getByRole("list").boundingBox())!;
  for (const last of [content, page.getByRole("contentinfo")]) {
    await expect(last).toBeInViewport();
    const box = (await last.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(tabs.y);
  }
}
