import { expect, test, type Page, type Route } from "@playwright/test";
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
  await pickStore(page, "willys", /Willys Exempelcentrum/);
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
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function openLaga(page: Page) {
  await transitionsDone(page);
  await tab(page, "Laga").click();
  await expect(page.getByRole("heading", { name: "Laga", exact: true })).toBeVisible();
}

/** Everything off the shopping list: the chicken at home, the rest in the cart. */
async function shopEverything(page: Page) {
  await transitionsDone(page);
  await tab(page, "Handla").click();
  await expect(page.getByRole("heading", { name: "Handla", exact: true })).toBeVisible();
  await transitionsDone(page);
  await page.getByRole("button", { name: "Kycklingfilé: hemma" }).click();
  await expect(page.getByText(/^Hemma \(1\)$/)).toBeVisible();
  const toCart = page.getByRole("button", { name: /: i korgen$/ });
  for (let left = (await toCart.count()) - 1; left >= 0; left--) {
    await toCart.first().click();
    await expect(toCart).toHaveCount(left);
  }
  await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();
}

/** Opens a card's ✕ and its question. */
async function askToRemove(page: Page) {
  await cookList(page).getByRole("button", { name: "Ta bort Kycklingwok" }).click();
  const question = page.getByRole("group", { name: "Ta bort Kycklingwok?" });
  await expect(question).toBeVisible();
  return question;
}

test("Laga visar varukorgens recept med mängderna för matlådorna, utan nät efter en omladdning", async ({ page }) => {
  await chooseStore(page);
  await addEightWoks(page);
  await openLaga(page);
  await expect(cookList(page).getByRole("listitem")).toHaveCount(1);
  await expect(cookList(page)).toContainText("Kycklingwok");
  await expect(cookList(page)).toContainText("8 matlådor");
  await expect(cookList(page).getByRole("link", { name: "Recept Kycklingwok" })).toBeVisible();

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

test("Laga visar vad en matlåda kostade utan det som fanns hemma, sparat när handlingen var klar, också utan nät", async ({
  page,
}) => {
  await chooseStore(page);
  await addEightWoks(page);
  await openLaga(page);
  // Nothing saved before the shopping list is done.
  await expect(cookList(page)).toContainText("26 min · Pris saknas");

  await shopEverything(page);
  await transitionsDone(page);
  await page.getByRole("link", { name: "Se vad det kostade" }).click();
  // The price waits for "Hur gick handlingen?" (feedback.spec.ts).
  await page.getByRole("button", { name: "Hoppa över" }).click();
  const perBox = page.getByText("Per matlåda för reavarorna").locator("..").getByRole("definition");
  await expect(perBox).toHaveText(/^≈ \d+ kr$/);
  const price = (await perBox.textContent())!;

  await openLaga(page);
  await expect(cookList(page)).toContainText(`26 min · ${price}/matlåda`);

  // Saved on the basket: there without the week, after a reload with the network gone.
  await page.route("**/*", (route: Route) =>
    new URL(route.request().url()).origin === new URL(page.url()).origin ? route.continue() : route.abort(),
  );
  await page.reload();
  await expect(cookList(page)).toContainText(`26 min · ${price}/matlåda`);
});

test("krysset frågar Ta bort?, Avbryt och Escape lämnar kortet, och Ja tar bort det från Laga för gott men inte ur varukorgen", async ({
  page,
}) => {
  await chooseStore(page);
  await addEightWoks(page);
  await openLaga(page);
  await transitionsDone(page);
  const remove = cookList(page).getByRole("button", { name: "Ta bort Kycklingwok" });

  // Ja is for good, so the focus waits on Avbryt, and goes back to the ✕ after it.
  let question = await askToRemove(page);
  await expect(question).toContainText("Ta bort?");
  await expect(question.getByRole("button", { name: "Avbryt" })).toBeFocused();
  await question.getByRole("button", { name: "Avbryt" }).click();
  await expect(question).toHaveCount(0);
  await expect(remove).toBeFocused();

  question = await askToRemove(page);
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(remove).toBeFocused();

  question = await askToRemove(page);
  await question.getByRole("button", { name: "Ja" }).click();
  await expect(cookList(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Välj matlådor" })).toBeFocused();
  // Only Laga leaves it: the basket still has the eight lunchboxes.
  await expect(tab(page, "Handla")).toHaveAccessibleName("Handla, 8 matlådor");

  await page.reload();
  await expect(page.getByText("Inga recept än")).toBeVisible();
  await expect(cookList(page)).toHaveCount(0);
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
