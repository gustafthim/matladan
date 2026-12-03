import { expect, test, type Page, type Route } from "@playwright/test";
import { transitionsDone } from "./helpers";

// scripts/e2e.mjs builds the app with this as NEXT_PUBLIC_API_URL; no request ever leaves the test.
// The e2e build has no Primat key, so every store gets the mock offers (src/lib/offers/mock.ts).
// The app lists the recipes with most of each on offer first, so the fixtures keep that order: wok (2 of 3), soup and
// salad (1 of 2 each).
const RECIPES = "https://api.e2e.test/recipes**";

const recipe = (n: number, overrides: Record<string, unknown> = {}) => ({
  id: `r${n}`,
  title: `Matlåda ${n}`,
  url: `https://example.test/recept/${n}`,
  source: n === 1 ? "Exempelköket" : null,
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
  ...overrides,
});

const recipes = (count: number) => ({ recipes: Array.from({ length: count }, (_, i) => recipe(i + 1)) });

const wok = recipe(1, {
  title: "Kycklingwok",
  description: "Snabb wok med grönsaker.",
  servings: "4 portioner",
  minutes: { prep: 10, cook: 16, total: 26 },
  rating: { value: 4.5, best: 5, count: 12 },
  categories: ["Middag", "Asiatiskt"],
  matchedIngredients: ["kycklingfilé", "broccoli"],
  missingIngredients: ["soja"],
  ingredients: [
    { text: "400 g kycklingfilé", group: null, note: null, optional: false, onSale: ["kycklingfilé"] },
    { text: "1 broccoli", group: null, note: null, optional: false, onSale: ["broccoli"] },
    { text: "2 msk soja", group: "Sås", note: "japansk", optional: false, onSale: [] },
    { text: "chili", group: "Sås", note: null, optional: true, onSale: [] },
  ],
  steps: [
    { text: "Skär kycklingen i bitar.", group: null },
    { text: "Woka allt i fem minuter.", group: null },
  ],
  notes: ["Går att frysa."],
});
const soup = recipe(2, {
  title: "Linssoppa",
  categories: ["Middag", "Soppa"],
  diets: ["vegetarian"],
  minutes: { prep: null, cook: null, total: 45 },
  matchedIngredients: ["kikärtor"],
  missingIngredients: ["lök"],
});
const salad = recipe(3, {
  title: "Laxsallad",
  categories: ["Lunch"],
  minutes: { prep: null, cook: null, total: 15 },
  matchedIngredients: ["laxfilé"],
  missingIngredients: ["citron"],
});

async function serve(page: Page, body: unknown) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: body }));
}

async function chooseStore(page: Page) {
  await page.goto("./");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
}

const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const filterButton = (page: Page) => page.getByRole("button", { name: /^Filter/ });
const filterPanel = (page: Page) => page.getByRole("group", { name: "Filter", exact: true });

test("skickar till butiksväljaren när ingen butik är vald", async ({ page }) => {
  await page.goto("./matlador/");

  await expect(page).toHaveURL(/\/matladan\/$/);
  await expect(page.getByRole("heading", { name: "Välj din matbutik" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toHaveCount(0);
});

test("skickar butikens erbjudanden och listar recept", async ({ page }) => {
  const requested: URL[] = [];
  await page.route(RECIPES, (route: Route) => {
    requested.push(new URL(route.request().url()));
    return route.fulfill({ json: { recipes: [wok, soup] } });
  });

  await chooseStore(page);

  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await expect(ideas(page)).toHaveCount(2);
  const first = ideas(page).first();
  await expect(first.getByRole("link", { name: "Kycklingwok" })).toHaveAttribute("href", /\/matlador\/recept\/\?id=r1$/);
  await expect(first.getByRole("paragraph")).toHaveText("26 min2 på rea");
  await expect(first).not.toContainText("soja");
  await expect(page.getByRole("button", { name: "Visa fler" })).toHaveCount(0);

  expect(requested).toHaveLength(1);
  expect(requested[0].searchParams.get("ingredients")?.split(",")).toEqual(
    expect.arrayContaining(["kycklingfilé", "laxfilé", "broccoli"]),
  );
});

test("sök, filter och sortering stannar ovanför resultaten när man scrollar", async ({ page }) => {
  const varied = Array.from({ length: 13 }, (_, i) =>
    recipe(i + 1, { minutes: { prep: null, cook: null, total: i % 2 ? 20 : 45 }, categories: [i % 2 ? "Middag" : "Lunch"] }),
  );
  await serve(page, { recipes: varied });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(10);
  await transitionsDone(page);

  await page.getByRole("button", { name: "Visa fler" }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  for (const control of [page.getByLabel("Sök bland matlådorna"), filterButton(page), page.getByLabel("Sortera")]) {
    const box = await control.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeLessThan(140);
  }

  await filterButton(page).click();
  const panel = await filterPanel(page).boundingBox();
  expect(panel!.y + panel!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
});

test("visar tio i taget och fler med Visa fler, utan nytt anrop", async ({ page }) => {
  let calls = 0;
  await page.route(RECIPES, (route: Route) => {
    calls++;
    return route.fulfill({ json: recipes(13) });
  });

  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(10);

  await page.getByRole("button", { name: "Visa fler" }).click();

  await expect(ideas(page)).toHaveCount(13);
  await expect(ideas(page).last()).toContainText("Matlåda 13");
  await expect(page.getByRole("button", { name: "Visa fler" })).toHaveCount(0);
  expect(calls).toBe(1);
});

test("söker och filtrerar bland veckans matlådor", async ({ page }) => {
  await serve(page, { recipes: [wok, soup, salad] });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(3);

  const search = page.getByLabel("Sök bland matlådorna");
  await search.fill("lax");
  await expect(ideas(page)).toHaveCount(1);
  await expect(ideas(page).first()).toContainText("Laxsallad");

  await search.fill("soja");
  await expect(ideas(page)).toHaveCount(1);
  await expect(ideas(page).first()).toContainText("Kycklingwok");

  await search.fill("");
  await expect(filterPanel(page)).toBeHidden();
  await filterButton(page).click();
  const filters = filterPanel(page);
  await expect(filters.getByRole("group").getByRole("button")).toHaveText(["Vegetariskt", "Högst 30 min", "Middag"]);
  await expect(filters.getByRole("group", { name: "Kost" })).toContainText("Vegetariskt");

  const dinner = filters.getByRole("button", { name: "Middag" });
  await dinner.click();
  await expect(dinner).toHaveAttribute("aria-pressed", "true");
  await expect(ideas(page)).toHaveCount(2);

  await filters.getByRole("button", { name: "Vegetariskt" }).click();
  await expect(ideas(page)).toHaveCount(1);
  await expect(ideas(page).first()).toContainText("Linssoppa");
  await expect(filterButton(page)).toHaveAccessibleName("Filter, 2 valda");

  await filters.getByRole("button", { name: "Visa 1 matlåda" }).click();
  await expect(filters).toBeHidden();
  await expect(filterButton(page)).toBeFocused();

  const chosen = page.getByRole("list", { name: "Valda filter" });
  await expect(chosen.getByRole("listitem")).toHaveText(["Vegetariskt✕", "Middag✕"]);
  await chosen.getByRole("button", { name: "Ta bort filter Vegetariskt" }).click();
  await expect(ideas(page)).toHaveCount(2);

  await search.fill("lax");
  await expect(page.getByText("Inga matlådor matchar.")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("0 matlådor");
});

test("filtermenyn flyter över listan och stängs med Escape, utanför eller Rensa", async ({ page }) => {
  await serve(page, { recipes: [wok, soup, salad] });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(3);
  await transitionsDone(page);
  const list = page.getByRole("list", { name: "Matlådeidéer" });
  const before = await list.boundingBox();

  await filterButton(page).click();
  const panel = filterPanel(page);
  await expect(panel).toBeVisible();
  await expect(filterButton(page)).toHaveAttribute("aria-expanded", "true");
  expect(await list.boundingBox()).toEqual(before);
  const box = await panel.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(filterButton(page)).toBeFocused();

  await filterButton(page).click();
  await panel.getByRole("button", { name: "Middag" }).click();
  await expect(ideas(page)).toHaveCount(2);
  await page.getByRole("heading", { name: "Veckans matlådor" }).click();
  await expect(panel).toBeHidden();
  await expect(ideas(page)).toHaveCount(2);

  await filterButton(page).click();
  await panel.getByRole("button", { name: "Rensa" }).click();
  await expect(ideas(page)).toHaveCount(3);
  await expect(panel.getByRole("button", { name: "Rensa" })).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Valda filter" })).toHaveCount(0);
});

test("sorterar veckans matlådor efter det som skiljer dem åt", async ({ page }) => {
  await serve(page, { recipes: [wok, soup, salad] });
  await chooseStore(page);
  const sort = page.getByLabel("Sortera");
  await expect(sort.getByRole("option")).toHaveText(["Bäst matchning", "Snabbast först", "Mest på rea"]);
  await expect(sort).toHaveValue("match");

  await sort.selectOption({ label: "Snabbast först" });
  await expect(ideas(page).getByRole("link")).toHaveText(["Laxsallad", "Kycklingwok", "Linssoppa"]);

  await sort.selectOption({ label: "Bäst matchning" });
  await expect(ideas(page).getByRole("link")).toHaveText(["Kycklingwok", "Linssoppa", "Laxsallad"]);
});

test("öppnar ett recept i en egen vy, med steg, detaljer och beviset på erbjudandet", async ({ page }) => {
  await serve(page, { recipes: [wok, soup] });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(2);
  await transitionsDone(page);

  await page.evaluate(() => {
    const original = document.startViewTransition.bind(document);
    Object.assign(window, { viewTransitions: 0 });
    document.startViewTransition = ((...args: Parameters<typeof original>) => {
      (window as unknown as { viewTransitions: number }).viewTransitions++;
      return original(...args);
    }) as typeof document.startViewTransition;
  });
  await ideas(page).first().getByRole("link", { name: "Kycklingwok" }).click();

  await expect(page).toHaveURL(/\/matlador\/recept\/\?id=r1$/);
  await expect(page.getByRole("heading", { level: 1, name: "Kycklingwok" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { viewTransitions: number }).viewTransitions)).toBe(1);

  await expect(page.getByRole("list", { name: "Om receptet" }).getByRole("listitem")).toHaveText([
    "26 min",
    "4 portioner",
    "★ 4,5 av 5 (12 betyg)",
  ]);
  await expect(page.getByText("Snabb wok med grönsaker.")).toBeVisible();

  const ingredients = page.getByRole("region", { name: "Ingredienser" });
  await expect(ingredients.getByRole("heading", { name: "Sås" })).toBeVisible();
  await expect(ingredients).toContainText("2 msk soja, japansk");
  await expect(ingredients).toContainText("chili (valfritt)");

  // Made to cook from: the offer behind a line stays folded away until the line is opened.
  const proof = ingredients.getByRole("list", { name: "Erbjudanden för 400 g kycklingfilé" });
  await expect(proof).toBeHidden();
  await expect(ingredients.getByText("400 g kycklingfilé").locator("..")).toContainText("Rea");
  await ingredients.getByText("400 g kycklingfilé").click();
  await ingredients.getByText("1 broccoli").click();
  await expect(proof).toContainText("Kycklingfilé");
  await expect(proof).toContainText(/89,00\skr/);
  await expect(proof).toContainText(/ord\. 119,00\skr/);
  await expect(ingredients.getByRole("list", { name: "Erbjudanden för 1 broccoli" })).toContainText("Broccoli");
  await expect(ingredients.getByRole("list", { name: /Erbjudanden för 2 msk soja/ })).toHaveCount(0);

  const steps = page.getByRole("region", { name: "Gör så här" });
  await expect(steps.getByRole("listitem")).toHaveText(["Skär kycklingen i bitar.", "Woka allt i fem minuter.", "Går att frysa."]);

  const original = page.getByRole("link", { name: /Originalreceptet hos Exempelköket/ });
  await expect(original).toHaveAttribute("href", "https://example.test/recept/1");
  await expect(original).toHaveAttribute("target", "_blank");

  await page.getByRole("link", { name: "← Veckans matlådor" }).click();
  await expect(page).toHaveURL(/\/matlador\/$/);
  await expect(ideas(page)).toHaveCount(2);
});

test("en receptlänk fungerar efter omladdning och säger till om receptet saknas", async ({ page }) => {
  await serve(page, { recipes: [wok] });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(1);

  await page.goto("./matlador/recept/?id=r1");
  await expect(page.getByRole("heading", { level: 1, name: "Kycklingwok" })).toBeVisible();

  await page.goto("./matlador/recept/?id=finns-inte");
  await expect(page.getByText("Receptet finns inte bland veckans matlådor.")).toBeVisible();
});

test("visar receptkällans fel och kan försöka igen", async ({ page }) => {
  let calls = 0;
  await page.route(RECIPES, (route: Route) => {
    calls++;
    if (calls === 1) {
      return route.fulfill({
        status: 429,
        json: { error: { code: "recipe_quota_reached", message: "Receptkällans kvot är slut för tillfället." } },
      });
    }
    return route.fulfill({ json: recipes(1) });
  });

  await chooseStore(page);

  const lunchboxes = page.getByRole("region", { name: "Veckans matlådor" });
  await expect(lunchboxes.getByRole("alert")).toContainText("Receptkällans kvot är slut för tillfället.");
  await page.getByRole("button", { name: "Försök igen" }).click();
  await expect(ideas(page)).toHaveCount(1);
});

test("säger till när inga recept matchar", async ({ page }) => {
  await serve(page, recipes(0));

  await chooseStore(page);

  await expect(page.getByText("Inga lunch- eller middagsrecept matchade veckans erbjudanden.")).toBeVisible();
});
