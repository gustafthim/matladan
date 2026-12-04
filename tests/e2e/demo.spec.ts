import { expect, test, type Page } from "@playwright/test";
import { pickStore, transitionsDone } from "./helpers";

// Demo mode reads public/demo-data.json (scripts/demo/generate.mjs) and calls no API, so nothing is mocked here.
const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const price = (text: string) => Number(/≈ (\d+) kr\/matlåda/.exec(text)?.[1]);

async function turnOnDemo(page: Page) {
  await page.goto("./");
  await page.getByRole("switch", { name: "Demo" }).click();
  await expect(page.getByRole("switch", { name: "Demo" })).toHaveAttribute("aria-checked", "true");
}

async function chooseDemoStore(page: Page) {
  await pickStore(page, "uppsala", /Uppsala Centrum/);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
}

test("demoläget är av från början och säger tydligt till när det är på", async ({ page }) => {
  let apiCalls = 0;
  await page.route("https://api.e2e.test/**", (route) => {
    apiCalls++;
    return route.abort();
  });
  await page.goto("./");
  await expect(page.getByRole("switch", { name: "Demo" })).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("Prisdata från")).toBeVisible();

  await turnOnDemo(page);
  await expect(page.getByText("Påhittad demodata")).toBeVisible();
  await chooseDemoStore(page);
  await expect(ideas(page).first()).toBeVisible();
  expect(apiCalls).toBe(0);

  await page.reload();
  await expect(page.getByRole("switch", { name: "Demo" })).toHaveAttribute("aria-checked", "true");
});

test("visar pris per matlåda, filtrerar på pris och sorterar billigast först", async ({ page }) => {
  await turnOnDemo(page);
  await chooseDemoStore(page);
  await expect(ideas(page).first()).toContainText(/≈ \d+ kr\/matlåda/);
  // The time and the price per lunchbox together, under the title.
  await expect(ideas(page).first().getByRole("paragraph").nth(1)).toHaveText(/^\d+ min · ≈ \d+ kr\/matlåda$/);
  // On one row, on a phone's narrow card too.
  const facts = ideas(page).first().getByRole("paragraph").nth(1);
  const [timeTop, priceTop] = await facts.locator(":scope > span:not([aria-hidden])").evaluateAll((spans) =>
    spans.map((span) => span.getBoundingClientRect().top),
  );
  expect(Math.abs(timeTop - priceTop)).toBeLessThan(2);

  await page.getByRole("button", { name: /^Filter/ }).click();
  const filters = page.getByRole("group", { name: "Filter", exact: true });
  // The demo's many filters fill the panel: it ends above the tab bar, so its close button takes a tap.
  const panel = (await filters.boundingBox())!;
  const tabs = (await page.getByRole("navigation", { name: "Flikar" }).getByRole("list").boundingBox())!;
  expect(panel.y + panel.height).toBeLessThanOrEqual(tabs.y);
  await filters.getByRole("button", { name: /^Visa \d+ matlådor$/ }).click({ trial: true });
  await expect(filters.getByRole("group", { name: "Pris" }).getByRole("button")).toHaveText([
    "Högst 30 kr/matlåda",
    "Högst 40 kr/matlåda",
  ]);
  await filters.getByRole("button", { name: "Högst 30 kr/matlåda" }).click();
  await page.keyboard.press("Escape");
  for (const text of await ideas(page).allTextContents()) expect(price(text)).toBeLessThanOrEqual(30);

  await page.getByRole("button", { name: "Ta bort filter Högst 30 kr/matlåda" }).click();
  await page.getByLabel("Sortera").selectOption({ label: "Billigast först" });
  const prices = (await ideas(page).allTextContents()).map(price);
  expect(prices).toEqual([...prices].sort((a, b) => a - b));
});

test("receptlådan visar vad varje ingrediens kostar och priset per matlåda", async ({ page }) => {
  await turnOnDemo(page);
  await chooseDemoStore(page);

  const first = ideas(page).first();
  const listed = price((await first.textContent()) ?? "");
  await transitionsDone(page);
  await first.getByRole("link").click();

  const recipe = page.getByRole("dialog");
  await expect(recipe.getByRole("list", { name: "Om receptet" })).toContainText(`≈ ${listed} kr/matlåda`);
  const ingredients = recipe.getByRole("region", { name: "Ingredienser" });
  await expect(ingredients).toContainText(/(≈ \d+|< 1) kr/);
  await expect(ingredients.getByText(/kr totalt/)).toBeVisible();
  // A line on offer opens to the pack to look for, its brand, the offer and what the line costs.
  const onSale = ingredients.locator("summary").filter({ hasText: "Rea" }).first();
  await onSale.click();
  const opened = onSale.locator("..");
  await expect(opened.getByRole("list", { name: /^Erbjudanden för/ })).toContainText("På rea");
  await expect(opened.getByRole("list", { name: /^Erbjudanden för/ })).toContainText(/ · \p{L}+/u);
  await expect(opened).toContainText(/t\.o\.m\. \d+ \p{L}+/u);
  await expect(opened).toContainText(/(≈ \d+|< 1) kr för /);
  // The demo's chains are made up, so an offer links to no chain's site, and its recipes have no original.
  await expect(opened.getByRole("link")).toHaveCount(0);
  await expect(recipe.getByRole("link", { name: /Originalreceptet/ })).toHaveCount(0);
});

test("att slå av demoläget glömmer demobutiken och börjar om vid butiksväljaren", async ({ page }) => {
  await turnOnDemo(page);
  await chooseDemoStore(page);

  await page.getByRole("switch", { name: "Demo" }).click();

  await expect(page).toHaveURL(/\/matladan\/$/);
  await expect(page.getByRole("heading", { name: "Välj din matbutik" })).toBeVisible();
  await expect(page.getByText("Prisdata från")).toBeVisible();
});

// The list once came in empty: its code loaded under a Suspense boundary inside the view transition, whose empty
// fallback is what slid in, and the cards popped in once the slide was over. Their icons were lazy, and popped in
// later still, and the demo week waited for the list's effect, which runs after the slide. What the transition
// shows is the page as it is when the transition is ready to animate.
test("listan kommer in hel med övergången: korten och deras ikoner finns när den börjar", async ({ page }) => {
  await turnOnDemo(page);
  await page.evaluate(() => {
    const original = document.startViewTransition.bind(document);
    document.startViewTransition = ((...args: Parameters<typeof original>) => {
      const transition = original(...args);
      void transition.ready.then(() => {
        const icon = document.querySelector<HTMLImageElement>("[data-recipe-card] img");
        Object.assign(window, {
          atReady: {
            heading: document.querySelector("h1")?.textContent,
            cards: document.querySelectorAll("[data-recipe-card]").length,

            icon: Boolean(icon?.complete && icon.naturalWidth > 0),
          },
        });
      });
      return transition;
    }) as typeof document.startViewTransition;
  });

  await chooseDemoStore(page);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { atReady?: unknown }).atReady))
    .toEqual({ heading: "Veckans matlådor", cards: 10, icon: true });
});
