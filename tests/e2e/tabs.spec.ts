import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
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
  steps: [{ text: "Woka allt i fem minuter.", group: null }],
  notes: [],
};

const filler = (n: number) => ({ ...wok, id: `f${n}`, title: `Matlåda ${n}`, ingredients: [], steps: [] });

const TABS = [
  { label: "Matlådor", heading: "Veckans matlådor", path: /\/matlador\/$/ },
  { label: "Veckan", heading: "Veckan", path: /\/matlador\/vecka\/$/ },
  { label: "Handla", heading: "Handla", path: /\/matlador\/handla\/$/ },
  { label: "Laga", heading: "Laga", path: /\/matlador\/laga\/$/ },
];

const bar = (page: Page) => page.getByRole("navigation", { name: "Flikar" });
const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });

async function chooseStore(page: Page, recipes: unknown[] = [wok]) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes } }));
  await page.goto("./");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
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
  await drawer.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await drawer.evaluate((dialog) => dialog.scrollTo(0, dialog.scrollHeight));
  const original = drawer.getByRole("link", { name: /Originalreceptet/ });
  await expect(original).toBeInViewport();
  const box = (await original.boundingBox())!;
  const onTop = await drawer.evaluate(
    (dialog, { x, y }) => dialog.contains(document.elementFromPoint(x, y)),
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  expect(onTop).toBe(true);
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  await goTo(page, "Veckan");
  await expectClearAtBottom(page, page.getByRole("button", { name: "Töm veckan" }));
  await goTo(page, "Handla");
  await expectClearAtBottom(page, page.getByRole("main").getByRole("listitem").last());
  await goTo(page, "Laga");
  await expectClearAtBottom(page, page.getByRole("list", { name: "Recept att laga" }).getByRole("listitem").last());
});

test("Visa veckan i receptlådan går till veckan, och Bakåt därifrån till listan", async ({ page }) => {
  await chooseStore(page);
  await openFirstRecipe(page);
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByRole("link", { name: "Visa veckan" })).toHaveCount(0);

  await drawer.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(drawer.getByRole("button", { name: /I varukorgen/ })).toBeDisabled();
  await transitionsDone(page);
  await drawer.getByRole("link", { name: "Visa veckan" }).click();

  await expect(heading(page, "Veckan")).toBeVisible();
  await expect(page).toHaveURL(/\/matlador\/vecka\/$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(tab(page, "Veckan")).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Varukorgen" })).toContainText("Kycklingwok");

  // The drawer's step was replaced: Back goes to the list, with the drawer closed.
  await transitionsDone(page);
  await page.goBack();
  await expect(heading(page, "Veckans matlådor")).toBeVisible();
  await expect(page).toHaveURL(/\/matlador\/$/);
  await expect(page.getByRole("dialog")).toBeHidden();
});

/** Scrolled to the end, the content and the footer under it sit wholly above the tab bar. */
async function expectClearAtBottom(page: Page, content: Locator) {
  await transitionsDone(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const tabs = (await bar(page).boundingBox())!;
  for (const last of [content, page.getByRole("contentinfo")]) {
    await expect(last).toBeInViewport();
    const box = (await last.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(tabs.y);
  }
}
