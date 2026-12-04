import { expect, test, type Page } from "@playwright/test";

// The store search's placeholder types examples letter by letter (src/lib/typing.ts). The page's clock is paused,
// so every frame comes when a test moves the clock on, never by chance.
const search = (page: Page) => page.getByLabel("Sök på butik, ort eller postnummer");
const typed = (page: Page) => page.getByTestId("typing-placeholder");

/** Moves the clock on by the shortest step of the typing until it shows `text`. */
async function typeUntil(page: Page, text: string) {
  const shown = () =>
    page.evaluate(() => document.querySelector("[data-testid=typing-placeholder]")?.textContent ?? null);
  for (let step = 0; step < 300; step++) {
    if ((await shown()) === text) return;
    await page.clock.runFor(40);
  }
  throw new Error(`The placeholder never typed "${text}".`);
}

async function open(page: Page) {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.goto("./");
  await expect(search(page)).toBeEnabled();
}

test("platshållaren skriver exempel och står still när fältet får fokus", async ({ page }) => {
  await open(page);
  await expect(typed(page)).toHaveCount(0);
  await expect(search(page)).toHaveAttribute("placeholder", "t.ex. Uppsala eller Willys");

  await typeUntil(page, "t.ex. Upp");
  await typeUntil(page, "t.ex. Uppsala");
  await typeUntil(page, "t.ex. Willys");
  // Only the eye sees the typing: the field's name and placeholder never change.
  await expect(typed(page)).toHaveAttribute("aria-hidden", "true");
  await expect(search(page)).toHaveAccessibleName("Sök på butik, ort eller postnummer");
  await expect(search(page)).toHaveAttribute("placeholder", "t.ex. Uppsala eller Willys");

  await search(page).focus();
  await expect(typed(page)).toHaveCount(0);
  await page.clock.runFor(10_000);
  await expect(typed(page)).toHaveCount(0);

  // For good on this visit: leaving the field does not start it again.
  await search(page).blur();
  await page.clock.runFor(10_000);
  await expect(typed(page)).toHaveCount(0);
  await expect(search(page)).toHaveAttribute("placeholder", "t.ex. Uppsala eller Willys");
});

test("platshållaren står still när fältet har en text", async ({ page }) => {
  await open(page);
  await typeUntil(page, "t.ex. Upp");

  // A value without focus, as autofill could give it.
  await search(page).evaluate((input: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "uppsala");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page.getByRole("list", { name: "Sökresultat" })).toBeVisible();
  await expect(typed(page)).toHaveCount(0);
  await page.clock.runFor(10_000);
  await expect(typed(page)).toHaveCount(0);
});

test("platshållaren står still vid minskad rörelse", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);

  await page.clock.runFor(10_000);
  await expect(typed(page)).toHaveCount(0);
  await expect(search(page)).toHaveAttribute("placeholder", "t.ex. Uppsala eller Willys");
});

test("demoläget skriver demots egna orter och kedjor", async ({ page }) => {
  await open(page);
  await page.getByRole("switch", { name: "Demo" }).click();
  await expect(search(page)).toHaveAttribute("placeholder", "t.ex. Uppsala eller Matkällan");

  await typeUntil(page, "t.ex. Matkällan");
});
