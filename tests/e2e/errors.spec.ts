import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { pickStore } from "./helpers";

// A failure shows the shared error notice (ErrorNotice.tsx): the tipped-over pot, a friendly heading and line with
// no status code, "Försök igen", and the technical message in a closed <details>. The API is mocked, as everywhere.
const RECIPES = "https://api.e2e.test/recipes**";

const recipe = {
  id: "r1",
  title: "Matlåda 1",
  url: "https://example.test/recept/1",
  source: null,
  description: null,
  servings: null,
  minutes: { prep: null, cook: null, total: null },
  rating: null,
  categories: [],
  diets: [],
  matchedIngredients: ["kycklingfilé"],
  missingIngredients: [],
  ingredients: [],
  steps: [],
  notes: [],
};

const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const notice = (page: Page) => page.getByTestId("error-notice");

/** Fails the recipes with `fail` until the returned function is called, then serves one recipe. */
async function serveRecipes(page: Page, fail: (route: Route) => Promise<void>) {
  let failing = true;
  await page.route(RECIPES, (route) => (failing ? fail(route) : route.fulfill({ json: { recipes: [recipe] } })));
  return () => {
    failing = false;
  };
}

async function chooseStore(page: Page) {
  await page.goto("./");
  await pickStore(page, "willys", /Willys Exempelcentrum/);
}

/** The alert holds the friendly heading and line, and nothing more. */
async function expectFriendly(box: Locator, heading: string, line: string) {
  const alert = box.getByRole("alert");
  await expect(alert.getByText(heading, { exact: true })).toBeVisible();
  await expect(alert.getByText(line, { exact: true })).toBeVisible();
  await expect(alert).toHaveText(heading + line);
}

/** No status code, "HTTP" or technical text shows, and the screen reader's alert has none either. */
async function expectNothingTechnical(box: Locator) {
  await expect(box.getByRole("alert")).not.toContainText(/\d|HTTP|Error/);
  await expect(box.getByText(/HTTP|\b5\d\d\b/)).toBeHidden();
  await expect(box.getByRole("group")).not.toHaveAttribute("open");
}

test("en 502 från receptkällan säger det vänligt, med tekniken bakom Visa tekniskt fel, och Försök igen hämtar igen", async ({
  page,
}) => {
  const recover = await serveRecipes(page, (route) =>
    route.fulfill({
      status: 502,
      json: { error: { code: "recipe_source_failed", message: "Receptkällan svarade med HTTP 500." } },
    }),
  );
  await chooseStore(page);

  const box = notice(page);
  await expectFriendly(box, "Vi når inte receptkällan just nu", "Vi kunde inte hämta veckans matlådor. Försök igen om en stund.");
  const art = box.locator("img");
  await expect(art).toBeVisible();
  await expect(art).toHaveAttribute("alt", "");
  expect(await art.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expectNothingTechnical(box);

  await box.getByText("Visa tekniskt fel").click();
  const technical = box.getByText(/RecipesError/);
  await expect(technical).toBeVisible();
  await expect(technical).toHaveText(
    "RecipesError (HTTP 502, recipe_source_failed): Receptkällan svarade med HTTP 500.",
  );

  recover();
  await box.getByRole("button", { name: "Försök igen" }).click();
  await expect(ideas(page)).toHaveCount(1);
  await expect(notice(page)).toHaveCount(0);
});

test("en 502 utan felkod är våra tekniska problem", async ({ page }) => {
  await serveRecipes(page, (route) => route.fulfill({ status: 502, body: "Bad gateway" }));
  await chooseStore(page);

  const box = notice(page);
  await expectFriendly(box, "Vi har tekniska problem just nu", "Vi kunde inte hämta veckans matlådor. Försök igen om en stund.");
  await expectNothingTechnical(box);
  await box.getByText("Visa tekniskt fel").click();
  await expect(box.getByText("RecipesError (HTTP 502, http_error): Receptkällan svarade med HTTP 502.")).toBeVisible();
});

test("utan svar alls ber den en kolla anslutningen", async ({ page }) => {
  const recover = await serveRecipes(page, (route) => route.abort("internetdisconnected"));
  await chooseStore(page);

  const box = notice(page);
  await expectFriendly(box, "Ingen internetanslutning", "Vi kunde inte hämta veckans matlådor. Kolla din anslutning och försök igen.");
  await box.getByText("Visa tekniskt fel").click();
  await expect(box.getByText(/^TypeError: /)).toBeVisible();

  recover();
  await box.getByRole("button", { name: "Försök igen" }).click();
  await expect(ideas(page)).toHaveCount(1);
});

test("butiksväljaren visar samma vänliga fel, och landningen scrollar inte", async ({ page }) => {
  // The e2e build has no Primat key, so the store list comes from the site itself; the demo's data can fail.
  await page.addInitScript(() => window.localStorage.setItem("matladan:demo", "on"));
  let failing = true;
  await page.route("**/demo-data.json", (route) =>
    failing ? route.fulfill({ status: 502, body: "Bad gateway" }) : route.fallback(),
  );
  await page.goto("./");

  const box = notice(page);
  await expectFriendly(box, "Vi har tekniska problem just nu", "Vi kunde inte hämta butikerna. Försök igen om en stund.");
  await expect(box.locator("img")).toBeVisible();
  await expectNothingTechnical(box);
  await expect(page.getByLabel("Sök på butik, ort eller postnummer")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);

  await box.getByText("Visa tekniskt fel").click();
  await expect(box.getByText("DemoDataError (HTTP 502): Demodatan svarade med HTTP 502.")).toBeVisible();

  failing = false;
  await box.getByRole("button", { name: "Försök igen" }).click();
  await expect(page.getByLabel("Sök på butik, ort eller postnummer")).toBeEnabled();
  await expect(notice(page)).toHaveCount(0);
});

test("veckan, handla och klart säger var och en vad som inte gick att hämta", async ({ page }) => {
  await serveRecipes(page, (route) => route.fulfill({ status: 503, body: "" }));
  await chooseStore(page);
  await expect(notice(page)).toBeVisible();

  for (const [path, line] of [
    ["matlador/vecka/", "Vi kunde inte hämta veckan. Försök igen om en stund."],
    ["matlador/handla/", "Vi kunde inte hämta inköpslistan. Försök igen om en stund."],
    ["matlador/klart/", "Vi kunde inte räkna ut vad veckan kostade. Försök igen om en stund."],
  ]) {
    await page.goto(path);
    await expectFriendly(notice(page), "Vi har tekniska problem just nu", line);
    await expectNothingTechnical(notice(page));
  }
});
