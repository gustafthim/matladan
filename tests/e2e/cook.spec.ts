import { expect, test, type Page, type Route } from "@playwright/test";
import { tab, transitionsDone } from "./helpers";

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
  steps: [
    { text: "Skär kycklingen i bitar.", group: null },
    { text: "Woka allt i fem minuter.", group: null },
  ],
  notes: [],
};

const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const cookList = (page: Page) => page.getByRole("list", { name: "Recept att laga" });

async function chooseStore(page: Page) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes: [wok] } }));
  await page.goto("./");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await expect(ideas(page).first()).toBeVisible();
}

/** Puts the wok in the basket with eight lunchboxes, twice the recipe's four. */
async function addEightWoks(page: Page) {
  await transitionsDone(page);
  await ideas(page).first().getByRole("link").click();
  const stepper = page.getByRole("dialog").getByRole("group", { name: "Antal matlådor" });
  for (let i = 0; i < 4; i++) await stepper.getByRole("button", { name: "En matlåda till" }).click();
  await expect(stepper).toContainText("8 matlådor");
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await transitionsDone(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function openLaga(page: Page) {
  await transitionsDone(page);
  await tab(page, "Laga").click();
  await expect(page.getByRole("heading", { name: "Laga", exact: true })).toBeVisible();
}

test("Laga visar varukorgens recept med mängderna för matlådorna, utan nät efter en omladdning", async ({ page }) => {
  await chooseStore(page);
  await addEightWoks(page);
  await openLaga(page);
  await expect(cookList(page).getByRole("listitem")).toHaveCount(1);
  await expect(cookList(page)).toContainText("Kycklingwok");
  await expect(cookList(page)).toContainText("8 matlådor");

  // From here on only the app's own files load: the API, and every other host, is gone.
  const origin = new URL(page.url()).origin;
  const blocked: string[] = [];
  await page.route("**/*", (route: Route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    blocked.push(route.request().url());
    return route.abort();
  });
  await page.reload();

  await transitionsDone(page);
  await cookList(page).getByRole("link", { name: "Kycklingwok" }).click();
  const drawer = page.getByRole("dialog", { name: "Kycklingwok" });
  await expect(drawer).toBeVisible();
  await expect(page).toHaveURL(/\/matlador\/laga\/\?recept=r1$/);
  const ingredients = drawer.getByRole("region", { name: "Ingredienser" });
  await expect(ingredients).toContainText("800 g kycklingfilé");
  await expect(ingredients).toContainText("2 broccoli");
  await expect(ingredients).toContainText("4 msk soja");
  // Nothing to buy while cooking.
  await expect(drawer.getByRole("group", { name: "Antal matlådor" })).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: /varukorgen/ })).toHaveCount(0);
  await expect(drawer.getByRole("link", { name: /Originalreceptet/ })).toBeVisible();

  // A tap on a step, anywhere on it, ticks it off, and another tap puts it back.
  const steps = drawer.getByRole("region", { name: "Gör så här" }).getByRole("checkbox");
  await expect(steps).toHaveCount(2);
  await expect(steps.first()).toHaveAccessibleName("Steg 1: Skär kycklingen i bitar.");
  await drawer.getByText("Woka allt i fem minuter.").click();
  await expect(steps.nth(1)).toBeChecked();
  await expect(steps.first()).not.toBeChecked();
  await steps.first().check();
  await expect(steps.first()).toBeChecked();
  await drawer.getByText("Woka allt i fem minuter.").click();
  await expect(steps.nth(1)).not.toBeChecked();

  // Closing goes back to the list, on the recipe's row.
  await transitionsDone(page);
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/matlador\/laga\/$/);
  await expect(cookList(page).getByRole("link", { name: "Kycklingwok" })).toBeFocused();
  expect(blocked).toEqual([]);
});

test("Laga håller skärmen vaken medan receptet är öppet", async ({ page }) => {
  // A stand-in for the Screen Wake Lock API, which counts what the page asks of it.
  await page.addInitScript(() => {
    const counts = { requested: 0, released: 0 };
    Object.assign(window, { wakeLocks: counts });
    const wakeLock = {
      request: async () => {
        counts.requested++;
        const sentinel = {
          released: false,
          release: async () => {
            if (!sentinel.released) counts.released++;
            sentinel.released = true;
          },
        };
        return sentinel;
      },
    };
    Object.defineProperty(navigator, "wakeLock", { value: wakeLock, configurable: true });
  });
  const counts = () => page.evaluate(() => (window as unknown as { wakeLocks: object }).wakeLocks);

  await chooseStore(page);
  await addEightWoks(page);
  await openLaga(page);
  expect(await counts()).toEqual({ requested: 0, released: 0 });

  await transitionsDone(page);
  await cookList(page).getByRole("link", { name: "Kycklingwok" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect.poll(counts).toEqual({ requested: 1, released: 0 });

  await transitionsDone(page);
  await page.getByRole("dialog").getByRole("button", { name: "Stäng" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(counts).toEqual({ requested: 1, released: 1 });
});

test("Laga utan recept i varukorgen visar vägen till matlådorna", async ({ page }) => {
  await chooseStore(page);
  await openLaga(page);
  await expect(page.getByText("Inga recept än")).toBeVisible();
  await expect(cookList(page)).toHaveCount(0);

  await transitionsDone(page);
  await page.getByRole("link", { name: "Välj matlådor" }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
});

test("Laga utan butik skickar till startsidan", async ({ page }) => {
  await page.goto("./matlador/laga/");
  await expect(page.getByLabel("Sök på butik, ort eller postnummer")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Flikar" })).toHaveCount(0);
});
