import { expect, test, type Page, type Route } from "@playwright/test";
import { transitionsDone } from "./helpers";

// The live flow runs against the mocked API (scripts/e2e.mjs builds with https://api.e2e.test) and the mock offers of
// src/lib/offers/mock.ts; the demo flow reads public/demo-data.json. No request leaves the test.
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
    { text: "chili", group: null, note: null, optional: true, onSale: [] },
  ],
  steps: [{ text: "Woka allt i fem minuter.", group: null }],
  notes: [],
};

const filler = (n: number) => ({ ...wok, id: `f${n}`, title: `Matlåda ${n}`, ingredients: [], steps: [] });

const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const basketButton = (page: Page) => page.getByRole("link", { name: /^Varukorg/ });

async function chooseLiveStore(page: Page, recipes: unknown[]) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes } }));
  await page.goto("./");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
}

async function chooseDemoStore(page: Page) {
  await page.goto("./");
  await page.getByRole("switch", { name: "Demo" }).click();
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("uppsala");
  await page.getByRole("button", { name: /Uppsala Centrum/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
}

/** Opens the first recipe of the list in its drawer. */
async function openFirstRecipe(page: Page) {
  await expect(ideas(page).first()).toBeVisible();
  await transitionsDone(page);
  await ideas(page).first().getByRole("link").click();
  await expect(page.getByRole("dialog").getByRole("group", { name: "Antal matlådor" })).toBeVisible();
}

/** Closes the recipe drawer, which covers the basket button while it is open. */
async function closeRecipe(page: Page) {
  await transitionsDone(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function openWeek(page: Page) {
  await transitionsDone(page);
  await basketButton(page).click();
  await expect(page.getByRole("heading", { name: "Veckan", exact: true })).toBeVisible();
}

async function openShopping(page: Page) {
  await transitionsDone(page);
  await page.getByRole("link", { name: "Handla" }).click();
  await expect(page.getByRole("heading", { name: "Handla" })).toBeVisible();
}

test("räknar om mängderna för 14 matlådor och planerar veckan med veckans erbjudanden", async ({ page }) => {
  await chooseLiveStore(page, [wok]);
  await expect(basketButton(page)).toHaveAccessibleName("Varukorg");
  await openFirstRecipe(page);

  const stepper = page.getByRole("group", { name: "Antal matlådor" });
  await expect(stepper).toContainText("4 matlådor");
  await expect(page.getByRole("region", { name: "Ingredienser" })).toContainText("400 g kycklingfilé");
  for (let i = 0; i < 10; i++) await stepper.getByRole("button", { name: "En matlåda till" }).click();
  await expect(stepper).toContainText("14 matlådor");
  const ingredients = page.getByRole("region", { name: "Ingredienser" });
  await expect(ingredients).toContainText("1 400 g kycklingfilé");
  await expect(ingredients).toContainText("3½ broccoli");
  await expect(ingredients).toContainText("7 msk soja");

  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(page.getByRole("button", { name: /I varukorgen/ })).toBeDisabled();
  await closeRecipe(page);
  await expect(basketButton(page)).toHaveAccessibleName("Varukorg, 14 matlådor");

  await openWeek(page);
  // Only the offers have a price with real data: the totals are theirs, and marked as an estimate.
  const summary = page.getByLabel("Veckans kostnad");
  await expect(summary).toContainText("Reavarorna kostar");
  await expect(summary).toContainText("≈ 104 kr");
  await expect(summary).toContainText("Du sparar");
  await expect(summary).toContainText("≈ 40 kr");
  await expect(summary).not.toContainText("Per matlåda");

  const calendar = page.getByRole("region", { name: "Kalender" });
  await expect(calendar.getByRole("status")).toHaveText("0 av 14 utlagda");
  await calendar.getByLabel("Måndag lunch").selectOption({ index: 1 });
  await expect(calendar.getByRole("status")).toHaveText("1 av 14 utlagda");
  await calendar.getByRole("button", { name: "Fyll veckan" }).click();
  await expect(calendar.getByRole("status")).toHaveText("14 av 14 utlagda");
  await expect(calendar.getByRole("button", { name: "Fyll veckan" })).toHaveCount(0);
  await expect(calendar.getByLabel("Söndag middag")).toHaveValue("r1");
  // A slot shows the lunchbox it eats, like an event in a calendar.
  await expect(calendar.getByLabel("Söndag middag").locator("..")).toContainText("Kycklingwok");

  await openShopping(page);
  await expect(page.getByRole("status")).toHaveText("0 av 3 klara");
  const chicken = page.getByRole("checkbox", { name: /Kycklingfilé/ });
  await expect(page.getByRole("listitem").filter({ has: chicken })).toContainText("1 400 g");
  await chicken.check();
  await expect(page.getByRole("status")).toHaveText("1 av 3 klara");
  await expect(page.getByText(/Reavarorna ≈ 104 kr/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole("checkbox", { name: /Kycklingfilé/ })).toBeChecked();
  await expect(page.getByRole("status")).toHaveText("1 av 3 klara");
});

test("demoläget räknar veckans kostnad, besparing och pris per matlåda exakt", async ({ page }) => {
  await chooseDemoStore(page);
  await openFirstRecipe(page);
  await page.getByRole("group", { name: "Antal matlådor" }).getByRole("button", { name: "En matlåda till" }).click();
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await closeRecipe(page);
  await expect(basketButton(page)).toHaveAccessibleName(/^Varukorg, \d+ matlådor$/);

  await openWeek(page);
  const summary = page.getByLabel("Veckans kostnad");
  await expect(summary).toContainText("Veckan kostar");
  await expect(summary).toContainText("Per matlåda");
  await expect(summary).not.toContainText("≈");
  await page.getByRole("button", { name: "Fyll veckan" }).click();
  await expect(page.getByRole("region", { name: "Kalender" }).getByRole("status")).toHaveText(/^(\d+) av \1 utlagda$/);

  await openShopping(page);
  const first = page.getByRole("checkbox").first();
  await first.check();
  await expect(page.getByRole("status")).toHaveText(/^1 av \d+ klara$/);
  await expect(page.getByText(/^Totalt \d+/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole("checkbox").first()).toBeChecked();
});

test("varukorgen är tom tills man lägger något i den, och man kan tömma den igen", async ({ page }) => {
  await chooseLiveStore(page, [wok]);
  await openWeek(page);
  await expect(page.getByText("Varukorgen är tom.")).toBeVisible();

  await transitionsDone(page);
  await page.getByRole("link", { name: "Välj matlådor" }).click();
  await openFirstRecipe(page);
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await closeRecipe(page);
  await openWeek(page);
  await page.getByRole("button", { name: "Ta bort Kycklingwok" }).click();
  await expect(page.getByText("Varukorgen är tom.")).toBeVisible();
});

test("varukorgsknappen täcker aldrig innehållet längst ner", async ({ page }) => {
  await chooseLiveStore(page, [wok, ...Array.from({ length: 12 }, (_, i) => filler(i + 2))]);
  await expect(ideas(page)).toHaveCount(10);
  await transitionsDone(page);

  const last = page.getByRole("button", { name: "Visa fler" });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expectClear(page, last);

  // The recipe drawer is in the top layer: the basket button stays under it, so nothing in it is ever covered.
  await page.evaluate(() => window.scrollTo(0, 0));
  await openFirstRecipe(page);
  const drawer = page.getByRole("dialog");
  await transitionsDone(page);
  await drawer.evaluate((dialog) => dialog.scrollTo(0, dialog.scrollHeight));
  const original = drawer.getByRole("link", { name: /Originalreceptet/ });
  await expect(original).toBeInViewport();
  const button = (await basketButton(page).boundingBox())!;
  const onTop = await drawer.evaluate(
    (dialog, { x, y }) => dialog.contains(document.elementFromPoint(x, y)),
    { x: button.x + button.width / 2, y: button.y + button.height / 2 },
  );
  expect(onTop).toBe(true);
});

test("kalendern har veckodagarna bredvid varandra, med veckans datum, och öppnar på i dag", async ({ page }) => {
  // Thursday 3 December 2026: the week runs from Monday 30 November to Sunday 6 December.
  await page.clock.setFixedTime(new Date(2026, 11, 3, 12));
  await chooseLiveStore(page, [wok]);
  await openFirstRecipe(page);
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await closeRecipe(page);
  await openWeek(page);

  const calendar = page.getByRole("region", { name: "Kalender" });
  const days = calendar.getByRole("list").getByRole("listitem");
  await expect(days).toHaveCount(7);
  await expect(days.first()).toContainText("Mån30");
  await expect(days.last()).toContainText("Sön6");

  // Side by side: Monday to Sunday along one row, lunch above dinner in each.
  const box = async (label: string) => (await calendar.getByLabel(label).boundingBox())!;
  const [monday, tuesday, sunday, mondayDinner] = await Promise.all(
    ["Måndag lunch", "Tisdag lunch", "Söndag lunch", "Måndag middag"].map(box),
  );
  expect(Math.round(tuesday.y)).toBe(Math.round(monday.y));
  expect(tuesday.x).toBeGreaterThan(monday.x);
  expect(sunday.x).toBeGreaterThan(tuesday.x);
  expect(mondayDinner.y).toBeGreaterThan(monday.y);

  // Today is marked, and in view where the week scrolls sideways.
  await expect(days.nth(3)).toHaveAttribute("data-today", "");
  await expect(calendar.getByLabel("Torsdag lunch")).toBeInViewport();
});

async function expectClear(page: Page, content: ReturnType<Page["locator"]>) {
  await expect(content).toBeInViewport();
  const button = (await basketButton(page).boundingBox())!;
  const box = (await content.boundingBox())!;
  const overlaps =
    box.x < button.x + button.width &&
    button.x < box.x + box.width &&
    box.y < button.y + button.height &&
    button.y < box.y + box.height;
  expect(overlaps).toBe(false);
}
