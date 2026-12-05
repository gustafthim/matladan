import { expect, test, type Page, type Route } from "@playwright/test";
import { pickStore, tab, transitionsDone } from "./helpers";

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
  await pickStore(page, "willys", /Willys Exempelcentrum/);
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
  await expect(first.getByRole("link", { name: "Välj Kycklingwok", exact: true })).toHaveAttribute(
    "href",
    /\/matlador\/\?recept=r1$/,
  );
  // Off the landing the header's wordmark is back, as the way home.
  await expect(page.getByRole("link", { name: "matlådan" })).toBeVisible();
  // The title, then the time alone: the live data has no price.
  await expect(first.getByRole("paragraph")).toHaveText(["Kycklingwok", "26 min"]);
  await expect(first).toContainText("2 på rea");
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
  await expect(page.getByRole("status").filter({ hasText: "matlåd" })).toHaveText("0 matlådor");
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

test("ett reglage sätter hur många varor man högst vill köpa, och rensas som de andra filtren", async ({ page }) => {
  const toBuy = (count: number) => Array.from({ length: count }, (_, i) => `vara ${i + 1}`);
  await serve(page, {
    recipes: [
      recipe(1, { title: "En vara", missingIngredients: toBuy(1) }),
      recipe(2, { title: "Tre varor", missingIngredients: toBuy(3) }),
      recipe(3, { title: "Åtta varor", missingIngredients: toBuy(8) }),
    ],
  });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(3);

  await filterButton(page).click();
  const slider = filterPanel(page).getByRole("slider", { name: "Varor att köpa" });
  // No limit by default, at the top end: every recipe shows, and no filter counts as chosen.
  await expect(slider).toHaveValue("50");
  await expect(slider).toHaveAttribute("aria-valuetext", "Ingen gräns");
  await expect(filterPanel(page).getByText("Ingen gräns")).toBeVisible();
  await expect(filterButton(page)).toHaveAccessibleName("Filter");
  // Drawn in the palette, not the browser's own, and tall enough for a finger.
  expect(await slider.evaluate((input) => getComputedStyle(input).appearance)).toBe("none");
  expect((await slider.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  // The keyboard moves it: Home to one item, an arrow a step up.
  await slider.focus();
  await page.keyboard.press("Home");
  await expect(slider).toHaveAttribute("aria-valuetext", "Högst 1 vara");
  await expect(ideas(page)).toHaveText([/En vara/]);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("3");
  await expect(filterPanel(page).getByText("Högst 3", { exact: true })).toBeVisible();
  await expect(ideas(page)).toHaveCount(2);
  await expect(filterButton(page)).toHaveAccessibleName("Filter, 1 valda");
  await expect(filterPanel(page).getByRole("button", { name: "Visa 2 matlådor" })).toBeVisible();

  // A press at the track's end moves it there: no limit again.
  const track = (await slider.boundingBox())!;
  await page.mouse.click(track.x + track.width - 2, track.y + track.height / 2);
  await expect(slider).toHaveValue("50");
  await expect(ideas(page)).toHaveCount(3);
  await slider.fill("7");
  await expect(ideas(page)).toHaveCount(2);

  await filterPanel(page).getByRole("button", { name: "Visa 2 matlådor" }).click();
  const chosen = page.getByRole("list", { name: "Valda filter" });
  await expect(chosen.getByRole("listitem")).toHaveText(["Högst 7 varor att köpa✕"]);
  await chosen.getByRole("button", { name: "Ta bort filter Högst 7 varor att köpa" }).click();
  await expect(ideas(page)).toHaveCount(3);
  await expect(chosen).toHaveCount(0);

  await filterButton(page).click();
  await expect(slider).toHaveValue("50");
  await slider.fill("2");
  await expect(ideas(page)).toHaveCount(1);
  await filterPanel(page).getByRole("button", { name: "Rensa" }).click();
  await expect(slider).toHaveValue("50");
  await expect(ideas(page)).toHaveCount(3);
  await expect(filterButton(page)).toHaveAccessibleName("Filter");
});

test("sorterar veckans matlådor efter det som skiljer dem åt", async ({ page }) => {
  await serve(page, { recipes: [wok, soup, salad] });
  await chooseStore(page);
  const sort = page.getByLabel("Sortera");
  await expect(sort.getByRole("option")).toHaveText(["Bäst matchning", "Snabbast först", "Mest på rea"]);
  await expect(sort).toHaveValue("match");

  await sort.selectOption({ label: "Snabbast först" });
  await expect(ideas(page).getByRole("link")).toHaveText(["Välj Laxsallad", "Välj Kycklingwok", "Välj Linssoppa"]);

  await sort.selectOption({ label: "Bäst matchning" });
  await expect(ideas(page).getByRole("link")).toHaveText(["Välj Kycklingwok", "Välj Linssoppa", "Välj Laxsallad"]);
});

const drawer = (page: Page) => page.getByRole("dialog");
const wokLink = (page: Page) => ideas(page).getByRole("link", { name: "Välj Kycklingwok", exact: true });

// "Välj" is the card's one control: the button that says what a tap does, and the link that covers the card. It opens
// the recipe, out of the card, without putting it in the basket: the drawer is where the visitor chooses how many.
test("Välj på kortet öppnar receptet, och är kortets enda kontroll", async ({ page }) => {
  await serve(page, { recipes: [wok, soup] });
  await chooseStore(page);
  await transitionsDone(page);
  const card = ideas(page).first();
  await expect(card.getByRole("link")).toHaveCount(1);
  await expect(card.getByRole("button")).toHaveCount(0);
  await expect(card.getByText("Välj", { exact: true })).toBeVisible();
  const choose = wokLink(page);
  expect((await choose.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await choose.click();

  await expect(page).toHaveURL(/\/matlador\/\?recept=r1$/);
  await expect(drawer(page)).toHaveAccessibleName("Kycklingwok");
  // It grew out of the card it was opened from.
  await expect(drawer(page)).toHaveAttribute("data-grow", "");
  await expect(drawer(page).getByRole("button", { name: "Lägg i varukorgen" })).toBeVisible();
  await expect(tab(page, "Handla")).toHaveAccessibleName("Handla");

  await drawer(page).getByRole("button", { name: "Stäng" }).click();
  await expect(drawer(page)).toBeHidden();
  await expect(choose).toBeFocused();
});

test("öppnar ett recept i en låda bredvid listan, med steg, detaljer och beviset på erbjudandet", async ({ page }) => {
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

  await wokLink(page).click();

  await expect(page).toHaveURL(/\/matlador\/\?recept=r1$/);
  const recipe = drawer(page);
  await expect(recipe).toBeVisible();
  await expect(recipe).toHaveAccessibleName("Kycklingwok");
  // The drawer slides in over the list: the view itself doesn't slide.
  expect(await page.evaluate(() => (window as unknown as { viewTransitions: number }).viewTransitions)).toBe(0);
  await expect(recipe.getByRole("heading", { level: 2, name: "Kycklingwok" })).toBeVisible();
  // The list stays where it was, under the drawer.
  await expect(page.getByRole("heading", { level: 1, name: "Veckans matlådor" })).toBeAttached();
  // Focus starts on the title, so a tap lights up no ring on the close button and a screen reader starts with the name.
  await expect(recipe.getByRole("heading", { level: 2, name: "Kycklingwok" })).toBeFocused();

  await expect(recipe.getByRole("list", { name: "Om receptet" }).getByRole("listitem")).toHaveText([
    "26 min",
    "4 portioner",
    "★ 4,5 av 5 (12 betyg)",
  ]);
  await expect(recipe.getByText("Snabb wok med grönsaker.")).toBeVisible();

  const ingredients = recipe.getByRole("region", { name: "Ingredienser" });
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

  const steps = recipe.getByRole("region", { name: "Gör så här" });
  await expect(steps.getByRole("listitem")).toHaveText(["Skär kycklingen i bitar.", "Woka allt i fem minuter.", "Går att frysa."]);

  await transitionsDone(page);
  await page.keyboard.press("Escape");
  await expect(recipe).toBeHidden();
  await expect(page).toHaveURL(/\/matlador\/$/);
  await expect(wokLink(page)).toBeFocused();
  await expect(ideas(page)).toHaveCount(2);
});

test("ett medlemspris visas som det, och en anteckning som raden redan säger visas en gång", async ({ page }) => {
  const tacos = recipe(4, {
    title: "Tacos",
    matchedIngredients: ["lövbiff"],
    ingredients: [
      { text: "400 g lövbiff", group: null, note: null, optional: false, onSale: ["lövbiff"] },
      { text: "5 tortillabröd, 22 cm i diameter", group: null, note: "22 cm i diameter", optional: false, onSale: [] },
    ],
  });
  await serve(page, { recipes: [tacos] });
  await chooseStore(page);
  await transitionsDone(page);
  await page.getByRole("link", { name: "Tacos" }).click();
  const ingredients = drawer(page).getByRole("region", { name: "Ingredienser" });

  await expect(ingredients.getByText("5 tortillabröd, 22 cm i diameter", { exact: true })).toBeVisible();
  await expect(ingredients).not.toContainText("22 cm i diameter, 22 cm i diameter");

  // The mock Lövbiff is a members' offer; at Willys it is a Medlemspris, never "Rea" or "På rea".
  const line = ingredients.getByText("400 g lövbiff").locator("..");
  await expect(line).toContainText("Medlemspris");
  await expect(line).not.toContainText("Rea");
  await ingredients.getByText("400 g lövbiff").click();
  const proof = ingredients.getByRole("list", { name: "Erbjudanden för 400 g lövbiff" });
  await expect(proof).toContainText(/Medlemspris\s*99,50\skr/);
  await expect(proof).toContainText(/ord\. 115,95\skr/);
  await expect(proof).not.toContainText("På rea");
});

test("länkar som öppnas i en ny flik säger det och visar var erbjudandet kommer ifrån", async ({ page }) => {
  await serve(page, { recipes: [wok] });
  await chooseStore(page);
  await transitionsDone(page);
  await wokLink(page).click();
  const recipe = drawer(page);
  await recipe.getByText("400 g kycklingfilé").click();

  // The mock offers are the chosen Willys store's, so the product is searched for at willys.se.
  const chain = recipe.getByRole("link", { name: "Visa Kycklingfilé hos Willys (öppnas i ny flik)" });
  await expect(chain).toHaveAttribute("href", "https://www.willys.se/sok?q=Kycklingfil%C3%A9");
  const original = recipe.getByRole("link", { name: "Originalreceptet hos Exempelköket (öppnas i ny flik)" });
  await expect(original).toHaveAttribute("href", "https://example.test/recept/1");

  for (const link of [chain, original]) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link.locator("svg")).toHaveAttribute("aria-hidden", "true");
    await expect(link.locator("svg")).toBeVisible();
  }
});

test("lådan öppnas där man är i listan, stängs med Stäng och lämnar fokus på raden", async ({ page }) => {
  await serve(page, recipes(10));
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(10);
  await transitionsDone(page);
  const row = ideas(page).getByRole("link", { name: "Välj Matlåda 9", exact: true });
  await row.scrollIntoViewIfNeeded();
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled).toBeGreaterThan(0);

  await row.click();
  await expect(drawer(page)).toHaveAccessibleName("Matlåda 9");
  // The list stays where it was under the drawer: no jump to the top.
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
  await transitionsDone(page);
  await drawer(page).getByRole("button", { name: "Stäng" }).click();

  await expect(drawer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/matlador\/$/);
  await expect(row).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
});

test("lådan växer ur kortet man trycker på och krymper tillbaka in i det", async ({ page }) => {
  await serve(page, { recipes: [wok, soup] });
  await chooseStore(page);
  await transitionsDone(page);
  await wokLink(page).click();
  await expect(drawer(page)).toBeVisible();
  // It grows out of the card, then stands where a drawer stands.
  await expect(drawer(page)).toHaveAttribute("data-grow", "");
  await transitionsDone(page);
  const card = (await ideas(page).first().boundingBox())!;
  const open = (await drawer(page).boundingBox())!;
  expect(open.height).toBeGreaterThan(card.height);

  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();
  await expect(wokLink(page)).toBeFocused();
});

/**
 * Closes the drawer with its ✕ and says how it looks in the same moment: Safari hides a dialog the moment it
 * closes, so the drawer must still be open, drawn and moving while it leaves.
 */
async function closeAndLook(page: Page) {
  return page.evaluate(() => {
    const dialog = document.querySelector("dialog")!;
    dialog.querySelector<HTMLButtonElement>('button[aria-label="Stäng"]')!.click();
    return {
      open: dialog.open,
      drawn: getComputedStyle(dialog).display !== "none",
      leaving: dialog.hasAttribute("data-leaving"),
      intoCard: dialog.hasAttribute("data-grow"),
      moving: dialog.getAnimations().length > 0,
    };
  });
}

test("lådan syns hela vägen in i kortet innan den stängs", async ({ page }) => {
  await serve(page, { recipes: [wok, soup] });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(2);
  await transitionsDone(page);

  await wokLink(page).click();
  await expect(drawer(page)).toBeVisible();
  await transitionsDone(page);
  expect(await closeAndLook(page)).toEqual({ open: true, drawn: true, leaving: true, intoCard: true, moving: true });
  await expect(drawer(page)).toBeHidden();
  await expect(wokLink(page)).toBeFocused();
});

test("lådan syns hela vägen ut när den glider bort, innan den stängs", async ({ page }) => {
  await serve(page, recipes(10));
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(10);
  // Opened from its address, with its card out of sight below, it slides in and out instead.
  await page.goto("./matlador/?recept=r10");
  await expect(drawer(page)).toBeVisible();
  await transitionsDone(page);
  expect(await closeAndLook(page)).toEqual({ open: true, drawn: true, leaving: true, intoCard: false, moving: true });
  await expect(drawer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/matlador\/$/);
});

/**
 * A tap on the card's drawing, away from its title: a finger on a phone, the mouse elsewhere. The press must not
 * shrink the title link's overlay, which covers the card, to the title mid-tap, or the tap misses the link.
 */
async function pressCardDrawing(page: Page) {
  const card = (await ideas(page).first().boundingBox())!;
  const x = card.x + card.width / 2;
  const y = card.y + card.height * 0.3;
  if (await page.evaluate(() => matchMedia("(pointer: coarse)").matches)) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

test("ett tryck var som helst på kortet öppnar receptet, inte bara på titeln", async ({ page }) => {
  await serve(page, { recipes: [wok, soup] });
  await chooseStore(page);
  // The view is in only once its cards are: until then the store's view transition may not have begun.
  await expect(ideas(page)).toHaveCount(2);
  await transitionsDone(page);

  await pressCardDrawing(page);

  await expect(drawer(page)).toBeVisible();
  await expect(page).toHaveURL(/\?recept=r1$/);
});

test.describe("med minskad rörelse", () => {
  test.use({ reducedMotion: "reduce" });

  test("tonar lådan in där den står, utan att växa ur kortet", async ({ page }) => {
    await serve(page, { recipes: [wok, soup] });
    await chooseStore(page);
    await wokLink(page).click();
    await expect(drawer(page)).toBeVisible();
    await expect(drawer(page)).not.toHaveAttribute("data-grow", "");
  });

  test("ett tryck på kortets teckning öppnar receptet också här", async ({ page }) => {
    await serve(page, { recipes: [wok, soup] });
    await chooseStore(page);
    await expect(ideas(page)).toHaveCount(2);

    await pressCardDrawing(page);

    await expect(drawer(page)).toBeVisible();
  });
});

test("ett recept har en egen adress som tål omladdning, Bakåt och Framåt", async ({ page }) => {
  await serve(page, { recipes: [wok] });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(1);
  await transitionsDone(page);

  await wokLink(page).click();
  await expect(drawer(page)).toHaveAccessibleName("Kycklingwok");
  await page.reload();
  await expect(drawer(page)).toHaveAccessibleName("Kycklingwok");
  await expect(drawer(page).getByRole("heading", { level: 2, name: "Kycklingwok" })).toBeFocused();

  // Opened with the address, closing drops the parameter instead of leaving the page.
  await transitionsDone(page);
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/matlador\/$/);
  await expect(wokLink(page)).toBeFocused();

  await transitionsDone(page);
  await wokLink(page).click();
  await expect(drawer(page)).toBeVisible();
  await page.goBack();
  await expect(drawer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/matlador\/$/);
  await page.goForward();
  await expect(drawer(page)).toHaveAccessibleName("Kycklingwok");
});

test("receptets gamla adress leder till lådan och lådan säger till om receptet saknas", async ({ page }) => {
  await serve(page, { recipes: [wok] });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(1);

  await page.goto("./matlador/recept/?id=r1");
  await expect(page).toHaveURL(/\/matlador\/\?recept=r1$/);
  await expect(drawer(page)).toHaveAccessibleName("Kycklingwok");

  await page.goto("./matlador/?recept=finns-inte");
  await expect(drawer(page)).toHaveAccessibleName("Receptet finns inte bland veckans matlådor.");
});

test("visar ett skelett av listan medan veckan laddas", async ({ page }) => {
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route(RECIPES, async (route: Route) => {
    await answered;
    await route.fulfill({ json: { recipes: [wok, soup] } });
  });

  await chooseStore(page);

  const list = page.getByRole("list", { name: "Matlådeidéer" });
  await expect(list).toHaveAttribute("aria-busy", "true");
  await expect(page.getByText("Laddar veckans matlådor")).toHaveAttribute("role", "status");
  await expect(page.locator("[data-skeleton]")).toHaveCount(6);
  // The rows are placeholders: nothing in them reaches a screen reader.
  await expect(ideas(page)).toHaveCount(0);

  answer();
  await expect(ideas(page)).toHaveCount(2);
  await expect(list).not.toHaveAttribute("aria-busy", "true");
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
});

test("visar veckan direkt utan skelett när sidan redan har den", async ({ page }) => {
  await serve(page, { recipes: [wok] });
  await chooseStore(page);
  await expect(ideas(page)).toHaveCount(1);
  await page.evaluate(() => {
    const seen = { skeleton: false };
    Object.assign(window, { seen });
    new MutationObserver(() => {
      if (document.querySelector("[data-skeleton]")) seen.skeleton = true;
    }).observe(document.body, { childList: true, subtree: true });
  });

  await transitionsDone(page);
  await tab(page, "Veckan").click();
  await expect(page.getByRole("heading", { name: "Veckan", exact: true })).toBeVisible();
  await transitionsDone(page);
  await page.getByRole("link", { name: "Välj matlådor" }).click();

  await expect(ideas(page)).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { seen: { skeleton: boolean } }).seen.skeleton)).toBe(false);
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
  await expect(lunchboxes.getByRole("alert")).toContainText("Vi når inte receptkällan just nu");
  await expect(lunchboxes.getByText("Receptkällans kvot är slut för tillfället.")).toBeHidden();
  await page.getByRole("button", { name: "Försök igen" }).click();
  await expect(ideas(page)).toHaveCount(1);
});

test("säger till när inga recept matchar", async ({ page }) => {
  await serve(page, recipes(0));

  await chooseStore(page);

  await expect(page.getByText("Inga lunch- eller middagsrecept matchade veckans erbjudanden.")).toBeVisible();
});
