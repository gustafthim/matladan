import { expect, test, type Page, type Route } from "@playwright/test";
import { pickStore, tab, transitionsDone } from "./helpers";

// Taking a recipe out of the basket again: from its drawer, and from Handla's summary of the basket's recipes.
// Runs against the mocked API (scripts/e2e.mjs builds with https://api.e2e.test) and the mock offers of
// src/lib/offers/mock.ts. No request leaves the test.
const RECIPES = "https://api.e2e.test/recipes**";

const line = (text: string, onSale: string[] = []) => ({ text, group: null, note: null, optional: false, onSale });

const recipe = (id: string, title: string, ingredients: ReturnType<typeof line>[]) => ({
  id,
  title,
  url: `https://example.test/recept/${id}`,
  source: "Exempelköket",
  description: null,
  servings: "4 portioner",
  minutes: { prep: null, cook: null, total: 20 },
  rating: null,
  categories: ["Middag"],
  diets: [],
  matchedIngredients: [],
  missingIngredients: [],
  ingredients,
  steps: [{ text: "Laga allt.", group: null }],
  notes: [],
});

// Both need a broccoli: the row they share shrinks when one of them goes.
const wok = recipe("wok", "Kycklingwok", [
  line("400 g kycklingfilé", ["kycklingfilé"]),
  line("1 broccoli", ["broccoli"]),
  line("2 msk soja"),
]);
const pasta = recipe("pasta", "Broccolipasta", [
  line("250 g pasta penne", ["pasta penne"]),
  line("1 broccoli", ["broccoli"]),
]);

const dialog = (page: Page) => page.getByRole("dialog");
const removeInDrawer = (page: Page) => dialog(page).getByRole("button", { name: "Ta bort ur varukorgen" });
const undo = (page: Page) => page.getByRole("button", { name: "Ångra" });
const removed = (page: Page, title: string) => page.getByRole("status").filter({ hasText: `Tog bort ${title}` });
const progress = (page: Page) => page.getByRole("status").filter({ hasText: /klara$/ });
const summary = (page: Page) => page.locator("summary[data-basket]");
// By its button: a row's hidden details name the recipes it goes into, "Broccolipasta" among them.
const row = (page: Page, label: string) =>
  page.locator("li[data-key]").filter({ has: page.getByRole("button", { name: new RegExp(`^${label}: i korgen$`, "i") }) });
const inCart = (page: Page) => page.getByText(/^I korgen \(\d+\)$/);
const total = (page: Page) => page.getByText(/^(Totalt|Reavarorna)/);

async function chooseStore(page: Page) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes: [wok, pasta] } }));
  await page.goto("./");
  await pickStore(page, "willys", /Willys Exempelcentrum/);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
}

async function openRecipe(page: Page, title: string) {
  const card = page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem").filter({ hasText: title });
  await expect(card).toBeVisible();
  await transitionsDone(page);
  await card.getByRole("link").click();
  await expect(dialog(page).getByRole("group", { name: "Antal matlådor" })).toBeVisible();
  await transitionsDone(page);
}

async function addToBasket(page: Page, title: string) {
  await openRecipe(page, title);
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(dialog(page)).toBeHidden();
}

async function openShopping(page: Page) {
  await transitionsDone(page);
  await tab(page, "Handla").click();
  await expect(page.getByRole("heading", { name: "Handla" })).toBeVisible();
  await transitionsDone(page);
}

test.describe("i receptets låda", () => {
  test.beforeEach(async ({ page }) => {
    await chooseStore(page);
    await addToBasket(page, "Kycklingwok");
    await openRecipe(page, "Kycklingwok");
  });

  test("Ta bort ur varukorgen tar ut receptet och lådan står kvar, och Ångra lägger tillbaka det", async ({ page }) => {
    await expect(dialog(page).getByRole("button", { name: "I varukorgen" })).toBeDisabled();
    await removeInDrawer(page).click();

    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole("button", { name: "Lägg i varukorgen" })).toBeEnabled();
    await expect(removeInDrawer(page)).toHaveCount(0);
    // The stepper keeps the count, so the same goes back with a tap.
    await expect(dialog(page).getByRole("group", { name: "Antal matlådor" })).toContainText("4 matlådor");
    await expect(removed(page, "Kycklingwok")).toBeVisible();
    // The bar is in the drawer, inside the screen, and not under the dialog's edge.
    const bar = (await undo(page).boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(bar.y + bar.height).toBeLessThanOrEqual(viewport.height);
    await expect(undo(page)).toBeInViewport();

    await undo(page).click();
    await expect(dialog(page).getByRole("button", { name: "I varukorgen" })).toBeDisabled();
    await expect(removeInDrawer(page)).toBeVisible();
    await expect(undo(page)).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(tab(page, "Handla")).toHaveAccessibleName("Handla, 4 matlådor");
  });

  test("från tangentbordet går fokus till Lägg i varukorgen, och tillbaka med Ctrl+Z", async ({ page }) => {
    // Safari doesn't focus a button it clicks: the keyboard does.
    await removeInDrawer(page).focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page).getByRole("button", { name: "Lägg i varukorgen" })).toBeFocused();

    await page.keyboard.press("ControlOrMeta+z");
    await expect(removeInDrawer(page)).toBeFocused();
    await expect(dialog(page).getByRole("button", { name: "I varukorgen" })).toBeDisabled();
  });

  test("borttaget är borta också efter en omladdning", async ({ page }) => {
    await removeInDrawer(page).click();
    await expect(dialog(page).getByRole("button", { name: "Lägg i varukorgen" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(tab(page, "Handla")).toHaveAccessibleName("Handla");

    await page.reload();
    await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
    await expect(tab(page, "Handla")).toHaveAccessibleName("Handla");
    await openShopping(page);
    await expect(page.getByText("Varukorgen är tom.")).toBeVisible();
  });
});

test.describe("på Handla", () => {
  test.beforeEach(async ({ page }) => {
    await chooseStore(page);
    await addToBasket(page, "Kycklingwok");
    await addToBasket(page, "Broccolipasta");
    await openShopping(page);
    await expect(progress(page)).toHaveText("0 av 4 klara");
    // The chicken in the cart: only the wok needs it, so its tick goes with the wok.
    await page.getByRole("button", { name: "Kycklingfilé: i korgen" }).click();
    await expect(inCart(page)).toHaveText("I korgen (1)");
    await expect(progress(page)).toHaveText("1 av 4 klara");
    await transitionsDone(page);
  });

  test("en hopfälld sammanfattning visar recepten, och Ta bort uppdaterar raderna, räknarna och totalen", async ({
    page,
  }) => {
    await expect(summary(page)).toHaveText("2 recept · 8 matlådor");
    await expect(page.getByRole("button", { name: "Ta bort Kycklingwok" })).toBeHidden();
    await expect(row(page, "Broccoli")).toContainText("2 st till Kycklingwok, Broccolipasta");
    const before = await total(page).textContent();
    expect(before).toMatch(/^Reavarorna ≈ 119 kr/);

    await summary(page).click();
    const wokRow = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Ta bort Kycklingwok" }) });
    await expect(wokRow).toContainText("Kycklingwok");
    await expect(wokRow).toContainText("4 matlådor");
    await page.getByRole("button", { name: "Ta bort Kycklingwok" }).click();

    await expect(removed(page, "Kycklingwok")).toBeVisible();
    await expect(summary(page)).toHaveText("1 recept · 4 matlådor");
    await expect(page.getByRole("button", { name: "Ta bort Kycklingwok" })).toHaveCount(0);
    // The rows only the wok needed are gone, the cart's tick with them; the broccoli they shared shrinks.
    await expect(row(page, "Kycklingfilé")).toHaveCount(0);
    await expect(row(page, "soja")).toHaveCount(0);
    await expect(inCart(page)).toHaveCount(0);
    await expect(row(page, "Broccoli")).toContainText("1 st till Broccolipasta");
    await expect(progress(page)).toHaveText("0 av 2 klara");
    await expect(tab(page, "Handla")).toHaveAccessibleName("Handla, 4 matlådor");
    // Only priced offers are left (the soy sauce had no price), so the total is exact: a broccoli and the pasta.
    await expect(total(page)).toHaveText(/^Totalt 30 kr/);

    await undo(page).click();
    await expect(summary(page)).toHaveText("2 recept · 8 matlådor");
    await expect(page.getByRole("button", { name: "Ta bort Kycklingwok" })).toBeVisible();
    await expect(row(page, "Broccoli")).toContainText("2 st till Kycklingwok, Broccolipasta");
    await expect(inCart(page)).toHaveText("I korgen (1)");
    await expect(progress(page)).toHaveText("1 av 4 klara");
    await expect(total(page)).toHaveText(before!);
    await expect(tab(page, "Handla")).toHaveAccessibleName("Handla, 8 matlådor");
  });

  test("borttaget är borta efter en omladdning, utan en gammal bock kvar", async ({ page }) => {
    await summary(page).click();
    await page.getByRole("button", { name: "Ta bort Kycklingwok" }).click();
    await expect(summary(page)).toHaveText("1 recept · 4 matlådor");

    await page.reload();
    await expect(summary(page)).toHaveText("1 recept · 4 matlådor");
    await expect(progress(page)).toHaveText("0 av 2 klara");
    const stored = await page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith("matladan:plan:"))
        .map((key) => localStorage.getItem(key))
        .join(),
    );
    expect(stored).not.toMatch(/wok|kycklingfil/i);

    // In the basket again, the chicken is back on the list, not in the cart.
    await transitionsDone(page);
    await tab(page, "Matlådor").click();
    await addToBasket(page, "Kycklingwok");
    await openShopping(page);
    await expect(progress(page)).toHaveText("0 av 4 klara");
    await expect(page.getByRole("button", { name: "Kycklingfilé: i korgen" })).toBeVisible();
  });

  test("från tangentbordet går fokus till nästa recept, och till rubriken när korgen är tom", async ({ page }) => {
    await summary(page).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Ta bort Kycklingwok" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Ta bort Broccolipasta" })).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(removed(page, "Broccolipasta")).toBeVisible();
    await expect(page.getByText("Varukorgen är tom.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Handla" })).toBeFocused();
    await expect(tab(page, "Handla")).toHaveAccessibleName("Handla");

    // Ångra is still there for the last one, and from it the focus goes back to its "Ta bort".
    await undo(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Ta bort Broccolipasta" })).toBeFocused();
    await expect(summary(page)).toHaveText("1 recept · 4 matlådor");
    await expect(progress(page)).toHaveText("0 av 2 klara");
  });
});
