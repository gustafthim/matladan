import { expect, test, type Page } from "@playwright/test";
import { transitionsDone } from "./helpers";

// The notes on the landing's table (src/components/DishNotes.tsx): a question and a dish, one note changing at a
// time. The page's clock is paused where a test counts on a change, so every change comes when the test says.
const search = (page: Page) => page.getByLabel("Sök på butik, ort eller postnummer");
const notes = (page: Page) => page.getByTestId("dish-notes").locator("li");
const pause = (page: Page) => page.getByRole("button", { name: "Pausa rätterna" });
/** The longest wait between two changes and the leave, with room to spare (src/lib/landing/rotation.ts). */
const ONE_CHANGE = 5500 * 1.25 + 380 + 100;

async function open(page: Page) {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.goto("./");
  await expect(search(page)).toBeEnabled();
}

function shownDishes(page: Page) {
  return notes(page).evaluateAll((all) => all.map((note) => note.textContent));
}

test("lapparna ligger bredvid ordmärket och sökrutan, aldrig på dem, och inom skärmen", async ({ page }) => {
  await page.goto("./");
  await expect(search(page)).toBeEnabled();
  await expect(notes(page).first()).toBeVisible();
  await transitionsDone(page);

  const clashes = await page.evaluate(() => {
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const others = {
      wordmark: rect("main h1"),
      label: rect("#store-picker-title"),
      search: rect("[data-tour=store-search] input"),
      header: rect("header"),
      footer: rect("footer"),
    };
    const meet = (a: DOMRect, b: DOMRect) =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    return [...document.querySelectorAll("[data-testid=dish-notes] li")]
      .map((note) => note.firstElementChild!.getBoundingClientRect())
      .filter((note) => note.width > 0)
      .flatMap((note) => [
        ...Object.entries(others)
          .filter(([, other]) => meet(note, other))
          .map(([name]) => `a note on the ${name}`),
        ...(note.left < 0 || note.top < 0 || note.right > innerWidth || note.bottom > innerHeight
          ? ["a note off the screen"]
          : []),
      ]);
  });
  expect(clashes).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
});

test("lapparna är dekor: dolda för skärmläsare och utan pekhändelser", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByTestId("dish-notes")).toHaveAttribute("aria-hidden", "true");
  await expect(page.getByTestId("dish-notes")).toHaveCSS("pointer-events", "none");
});

test("en lapp i taget byts mot en ny rätt", async ({ page }) => {
  await open(page);
  const before = await shownDishes(page);

  await page.clock.runFor(ONE_CHANGE);
  const after = await shownDishes(page);
  expect(after.filter((dish, slot) => dish !== before[slot])).toHaveLength(1);
});

test("pausknappen stoppar lapparna och startar dem igen", async ({ page }) => {
  await open(page);
  await pause(page).click();
  await expect(page.getByRole("button", { name: "Spela rätterna" })).toBeVisible();
  const before = await shownDishes(page);

  await page.clock.runFor(ONE_CHANGE * 3);
  expect(await shownDishes(page)).toEqual(before);

  await page.getByRole("button", { name: "Spela rätterna" }).click();
  await page.clock.runFor(ONE_CHANGE * 2);
  expect(await shownDishes(page)).not.toEqual(before);
});

test("lapparna står still medan sökrutan har fokus", async ({ page }) => {
  await open(page);
  await search(page).focus();
  const before = await shownDishes(page);

  await page.clock.runFor(ONE_CHANGE * 3);
  expect(await shownDishes(page)).toEqual(before);
});

test("pausknappen finns bara på startsidan", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("switch", { name: "Demo" }).click();
  await expect(pause(page)).toBeVisible();

  await search(page).fill("uppsala");
  await page.getByRole("button", { name: /Uppsala Centrum/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await expect(pause(page)).toHaveCount(0);
});

test.describe("med minskad rörelse", () => {
  test.use({ reducedMotion: "reduce" });

  test("ligger lapparna still och pausknappen behövs inte", async ({ page }) => {
    await open(page);
    await expect(notes(page).first()).toBeVisible();
    await expect(pause(page)).toBeHidden();
    const before = await shownDishes(page);

    await page.clock.runFor(ONE_CHANGE * 3);
    expect(await shownDishes(page)).toEqual(before);
  });
});
