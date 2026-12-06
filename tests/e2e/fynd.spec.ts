import { expect, test, type Page, type Route } from "@playwright/test";
import { pickStore, tab, transitionsDone } from "./helpers";

// Mina fynd, Matlådor's second mode (?lage=fynd): recipes for items the visitor types, such as the store's clearance
// shelf, with or without the week's offers. The API is mocked, as everywhere; the e2e build has no Primat key, so the
// offers are the mock offers (src/lib/offers/mock.ts), whose pantry starts kycklingfilé, laxfilé, nötfärs, lövbiff.
const RECIPES = "https://api.e2e.test/recipes**";

const line = (text: string, onSale: string[] = []) => ({ text, group: null, note: null, optional: false, onSale });

const recipe = (id: string, title: string, overrides: Record<string, unknown> = {}) => ({
  id,
  title,
  url: `https://example.test/recept/${id}`,
  source: null,
  description: null,
  servings: "4 portioner",
  minutes: { prep: null, cook: null, total: 30 },
  rating: null,
  categories: [],
  diets: [],
  matchedIngredients: [],
  missingIngredients: [],
  ingredients: [],
  steps: [{ text: "Laga.", group: null }],
  notes: [],
  ...overrides,
});

// The Worker lists the salmon first (more of it covered); the pie uses both of the visitor's items, the gratin one.
const salmon = recipe("lax", "Laxlåda", {
  matchedIngredients: ["laxfilé"],
  missingIngredients: ["citron"],
  ingredients: [line("400 g laxfilé", ["laxfilé"]), line("1 citron")],
});
const gratin = recipe("gratang", "Kycklinggratäng", {
  minutes: { prep: null, cook: null, total: 50 },
  matchedIngredients: ["kycklingfilé"],
  missingIngredients: ["potatis"],
  ingredients: [line("300 g kycklingfilé", ["kycklingfilé"]), line("6 potatisar")],
});
const pie = recipe("paj", "Kycklingpaj", {
  matchedIngredients: ["kycklingfilé", "crème fraiche"],
  missingIngredients: ["ägg"],
  ingredients: [
    line("300 g kycklingfilé", ["kycklingfilé"]),
    line("2 dl crème fraiche", ["crème fraiche"]),
    line("3 ägg"),
  ],
});
// The same pie as a search for the items alone answers it: "kycklingfilé" wasn't sent, so nothing covers its line.
const pieItemsOnly = recipe("paj", "Kycklingpaj", {
  matchedIngredients: ["crème fraiche"],
  missingIngredients: ["kycklingfilé", "ägg"],
  ingredients: [line("300 g kycklingfilé"), line("2 dl crème fraiche", ["crème fraiche"]), line("3 ägg")],
});

/** Answers /recipes with `respond` and keeps each request's ingredients, as the Worker would read them. */
async function serveRecipes(page: Page, respond: (route: Route, names: string[]) => Promise<void>) {
  const asked: string[][] = [];
  await page.route(RECIPES, (route) => {
    const names = new URL(route.request().url()).searchParams.get("ingredients")!.split(",");
    asked.push(names);
    return respond(route, names);
  });
  return asked;
}

const ideas = (page: Page) => page.getByRole("list", { name: "Recept till dina varor" }).getByRole("listitem");
const field = (page: Page) => page.getByRole("textbox", { name: "Lägg till en vara" });
const chips = (page: Page) => page.getByRole("list", { name: "Dina varor" }).getByRole("listitem");
/** Each chip's item, without its remove button. */
const chipItems = (page: Page) => chips(page).locator(":scope > span");
const modes = (page: Page) => page.getByRole("radiogroup", { name: "Recept från" });
const toFynd = (page: Page) => modes(page).getByRole("radio", { name: "Mina fynd" });
const matchAll = (page: Page) => page.getByRole("radio", { name: "Alla varor" });
const offersSwitch = (page: Page) => page.getByRole("switch", { name: "Ta med veckans erbjudanden" });
const showButton = (page: Page) => page.getByRole("button", { name: "Visa recept" });
const EMPTY = "Lägg in varor du har hittat, så letar vi recept till dem.";

/** Where the header's Demo switch ends: a view wider than the screen pushes it out. */
const headerEnd = async (page: Page) => (await page.getByRole("switch", { name: "Demo" }).boundingBox())!.x;

async function openLunchboxes(page: Page) {
  await page.goto("./");
  await pickStore(page, "willys", /Willys Exempelcentrum/);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await transitionsDone(page);
}

async function openFynd(page: Page) {
  await openLunchboxes(page);
  await toFynd(page).click();
  await expect(page).toHaveURL(/\/matlador\/\?lage=fynd$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mina fynd" })).toBeVisible();
  await transitionsDone(page);
}

async function addItems(page: Page, ...items: string[]) {
  for (const item of items) {
    await field(page).fill(item);
    await field(page).press("Enter");
    await expect(chips(page).filter({ hasText: item })).toHaveCount(1);
  }
}

test("Mina fynd är ett läge i Matlådor: adressen, rubriken och titeln följer, och Bakåt lämnar Matlådor", async ({
  page,
}) => {
  await serveRecipes(page, (route) => route.fulfill({ json: { recipes: [salmon] } }));
  await openLunchboxes(page);
  const end = await headerEnd(page);
  await expect(modes(page).getByRole("radio", { name: "Veckans erbjudanden" })).toBeChecked();
  await expect(page).toHaveTitle("Veckans matlådor | Matlådan");

  await toFynd(page).click();

  await expect(page).toHaveURL(/\/matlador\/\?lage=fynd$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mina fynd" })).toBeVisible();
  await expect(page).toHaveTitle("Mina fynd | Matlådan");
  await expect(toFynd(page)).toBeChecked();
  await expect(tab(page, "Matlådor")).toHaveAttribute("aria-current", "page");
  // The item field stands where the search was; nothing to look for yet, so no button.
  await expect(page.getByRole("searchbox", { name: "Sök bland matlådorna" })).toHaveCount(0);
  await expect(field(page)).toHaveAttribute("placeholder", "t.ex. kycklingfilé");
  await expect(page.getByRole("radio", { name: "Någon av varorna" })).toBeChecked();
  await expect(offersSwitch(page)).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText(EMPTY)).toBeVisible();
  await expect(showButton(page)).toHaveCount(0);
  await transitionsDone(page);
  // The field's own width once widened the page on a phone, pushing the header past the screen's edge.
  expect(await headerEnd(page)).toBeCloseTo(end, 0);

  await modes(page).getByRole("radio", { name: "Veckans erbjudanden" }).click();
  await expect(page).toHaveURL(/\/matlador\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Veckans matlådor" })).toBeVisible();
  await expect(page).toHaveTitle("Veckans matlådor | Matlådan");
  await transitionsDone(page);

  // The mode replaced the address each time: Back goes to the store picker, the step before Matlådor.
  await page.goBack();
  await expect(page).not.toHaveURL(/\/matlador\//);
});

test("butiken är en knapp som byter butik", async ({ page }) => {
  await serveRecipes(page, (route) => route.fulfill({ json: { recipes: [salmon] } }));
  await openLunchboxes(page);

  const store = page.getByRole("button", { name: "Willys Exempelcentrum, byt butik" });
  await expect(store).toHaveText("Willys Exempelcentrum");
  await store.click();
  await expect(page.getByLabel("Sök på butik, ort eller postnummer")).toBeVisible();
});

test("varor läggs till och tas bort som chips, högst tio, och finns kvar efter en omladdning", async ({ page }) => {
  const asked = await serveRecipes(page, (route) => route.fulfill({ json: { recipes: [] } }));
  await openFynd(page);

  await addItems(page, "Kycklingfilé");
  await field(page).fill("crème fraiche");
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).toBeFocused();
  // The same item again, in another case, is the same item.
  await field(page).fill("KYCKLINGFILÉ");
  await field(page).press("Enter");
  await expect(chipItems(page)).toHaveText(["Kycklingfilé", "crème fraiche"]);
  await expect(page.getByText(EMPTY)).toHaveCount(0);

  await addItems(page, "lök", "morot", "gurka", "ost", "ris", "bönor", "majs", "tomat");
  await expect(chips(page)).toHaveCount(10);
  await expect(field(page)).toBeDisabled();
  await expect(field(page)).toHaveAttribute("placeholder", "Högst 10 varor");

  await page.getByRole("button", { name: "Ta bort crème fraiche" }).click();
  await expect(chips(page)).toHaveCount(9);
  await expect(field(page)).toBeEnabled();
  // The focus goes on to the next item's button.
  await expect(page.getByRole("button", { name: "Ta bort lök" })).toBeFocused();

  // A reload shows the items and the button, and asks for nothing.
  const before = asked.length;
  await page.reload();
  await expect(chipItems(page)).toHaveText(["Kycklingfilé", "lök", "morot", "gurka", "ost", "ris", "bönor", "majs", "tomat"]);
  await expect(showButton(page)).toBeVisible();
  await expect(showButton(page)).not.toHaveAttribute("aria-disabled");
  await expect(ideas(page)).toHaveCount(0);
  expect(asked).toHaveLength(before);
});

test("Visa recept frågar en gång; brytaren gäller från nästa tryck, och reavaror märks ändå", async ({ page }) => {
  const asked = await serveRecipes(page, (route, names) =>
    route.fulfill({ json: { recipes: names.includes("laxfilé") ? [salmon, pie] : [pieItemsOnly] } }),
  );
  await openFynd(page);
  const before = asked.length;
  await addItems(page, "Crème fraiche", "Kycklingfilé");
  // Adding items asks for nothing.
  expect(asked).toHaveLength(before);

  await showButton(page).click();

  await expect(ideas(page)).toHaveCount(1);
  expect(asked).toHaveLength(before + 1);
  // The items first, then the week's offers in the pantry's order, each name once.
  expect(asked.at(-1)).toEqual([
    "crème fraiche",
    "kycklingfilé",
    "laxfilé",
    "nötfärs",
    "lövbiff",
    "broccoli",
    "paprika",
    "lime",
    "fetaost",
    "jasminris",
    "pasta penne",
    "krossade tomater",
    "kikärtor",
  ]);
  // The salmon uses none of the items, so it isn't shown. Up to date: quiet, and still there.
  await expect(ideas(page).getByRole("link")).toHaveText(["Välj Kycklingpaj"]);
  await expect(showButton(page)).toHaveAttribute("aria-disabled", "true");

  // The switch changes nothing shown until the next press.
  await offersSwitch(page).click();
  await expect(offersSwitch(page)).toHaveAttribute("aria-checked", "false");
  await expect(showButton(page)).not.toHaveAttribute("aria-disabled");
  await page.waitForTimeout(500);
  expect(asked).toHaveLength(before + 1);
  await expect(ideas(page)).toHaveCount(1);

  await showButton(page).click();
  await expect.poll(() => asked.length).toBe(before + 2);
  expect(asked.at(-1)).toEqual(["crème fraiche", "kycklingfilé"]);
  // The visitor's own items are no offer; the line on offer is still marked, though the search didn't send it.
  await expect(ideas(page).first()).toContainText("Använder: crème fraiche, kycklingfilé");
  await expect(ideas(page).first()).toContainText("1 på rea");

  await page.reload();
  await expect(offersSwitch(page)).toHaveAttribute("aria-checked", "false");
});

test("Alla varor och Någon av varorna sållar det som hämtats direkt, utan att fråga igen", async ({ page }) => {
  const asked = await serveRecipes(page, (route) => route.fulfill({ json: { recipes: [gratin, salmon, pie] } }));
  await openFynd(page);
  await addItems(page, "kycklingfilé", "crème fraiche");
  await showButton(page).click();
  await expect(ideas(page)).toHaveCount(2);
  const after = asked.length;

  await matchAll(page).click();
  await expect(ideas(page).getByRole("link")).toHaveText(["Välj Kycklingpaj"]);
  await page.getByRole("radio", { name: "Någon av varorna" }).click();
  await expect(ideas(page)).toHaveCount(2);
  expect(asked).toHaveLength(after);
  await expect(showButton(page)).toHaveAttribute("aria-disabled", "true");

  await matchAll(page).click();
  await page.reload();
  await expect(matchAll(page)).toBeChecked();
});

test("korten säger vilka varor receptet använder, flest först, och öppnar i Mina fynds låda", async ({ page }) => {
  await serveRecipes(page, (route) => route.fulfill({ json: { recipes: [gratin, salmon, pie] } }));
  await openFynd(page);
  await addItems(page, "Kycklingfilé", "crème fraiche");
  await showButton(page).click();

  await expect(ideas(page).getByRole("link")).toHaveText(["Välj Kycklingpaj", "Välj Kycklinggratäng"]);
  await expect(ideas(page).first().getByText("Använder: kycklingfilé, crème fraiche", { exact: true })).toBeVisible();
  // The filter and the sort stay, with Bäst matchning first.
  await expect(page.getByRole("combobox", { name: "Sortera" })).toHaveValue("match");
  await expect(page.getByRole("button", { name: /^Filter/ })).toBeVisible();

  await ideas(page).getByRole("link", { name: "Välj Kycklingpaj" }).click();
  await expect(page).toHaveURL(/\/matlador\/\?lage=fynd&recept=paj$/);
  const drawer = page.getByRole("dialog");
  await expect(drawer).toHaveAccessibleName("Kycklingpaj");
  await expect(drawer.getByRole("button", { name: "Lägg i varukorgen" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(ideas(page).getByRole("link", { name: "Välj Kycklingpaj" })).toBeFocused();
  await expect(page).toHaveURL(/\/matlador\/\?lage=fynd$/);
});

test("en 502 från receptkällan visar det vänliga felet, och Försök igen hämtar igen", async ({ page }) => {
  let failing = true;
  await serveRecipes(page, (route, names) =>
    failing && names.includes("krämig")
      ? route.fulfill({
          status: 502,
          json: { error: { code: "recipe_source_failed", message: "Receptkällan svarade med HTTP 500." } },
        })
      : route.fulfill({ json: { recipes: [recipe("sas", "Krämig pasta", { ingredients: [line("2 dl krämig sås", ["krämig"])] })] } }),
  );
  await openFynd(page);
  await addItems(page, "krämig");
  await showButton(page).click();

  const notice = page.getByTestId("error-notice");
  const alert = notice.getByRole("alert");
  await expect(alert).toHaveText("Vi når inte receptkällan just nuVi kunde inte hämta recept till dina varor. Försök igen om en stund.");
  await expect(alert).not.toContainText(/\d|HTTP|Error/);
  await notice.getByText("Visa tekniskt fel").click();
  await expect(notice.getByText("RecipesError (HTTP 502, recipe_source_failed): Receptkällan svarade med HTTP 500.")).toBeVisible();

  failing = false;
  await notice.getByRole("button", { name: "Försök igen" }).click();
  await expect(ideas(page)).toHaveCount(1);
  await expect(page.getByTestId("error-notice")).toHaveCount(0);
});

test("allt går med bara tangentbordet", async ({ page, browserName }) => {
  await serveRecipes(page, (route) => route.fulfill({ json: { recipes: [pie] } }));
  await openLunchboxes(page);

  // The mode is radios: an arrow key moves to Mina fynd.
  await modes(page).getByRole("radio", { name: "Veckans erbjudanden" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/\/matlador\/\?lage=fynd$/);
  await expect(toFynd(page)).toBeFocused();
  await transitionsDone(page);

  await field(page).focus();
  await page.keyboard.type("kycklingfilé");
  await page.keyboard.press("Enter");
  await page.keyboard.type("gurka");
  await page.keyboard.press("Enter");
  await expect(chipItems(page)).toHaveText(["kycklingfilé", "gurka"]);

  // Field, "Lägg till", then each item's button.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Lägg till" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Ta bort gurka" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(chipItems(page)).toHaveText(["kycklingfilé"]);
  await expect(page.getByRole("button", { name: "Ta bort kycklingfilé" })).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Någon av varorna" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(offersSwitch(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(offersSwitch(page)).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Tab");
  await expect(showButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(ideas(page)).toHaveCount(1);

  // Playwright's WebKit, like Safari by default, leaves links out of the Tab order: there the card's link is focused
  // as Safari's "Press Tab to highlight each item" would.
  const choose = ideas(page).getByRole("link", { name: "Välj Kycklingpaj" });
  if (browserName === "webkit") await choose.focus();
  else await page.keyboard.press("Tab");
  await expect(choose).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveAccessibleName("Kycklingpaj");
});

test.describe("demoläget", () => {
  async function openDemo(page: Page) {
    await page.goto("./");
    await page.getByRole("switch", { name: "Demo" }).click();
    await pickStore(page, "uppsala", /Uppsala Centrum/);
    await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
    await transitionsDone(page);
    await toFynd(page).click();
    await expect(page.getByRole("heading", { level: 1, name: "Mina fynd" })).toBeVisible();
    await transitionsDone(page);
  }

  test("hittar recept till varorna utan nät, med reavarorna märkta", async ({ page }) => {
    let apiCalls = 0;
    await page.route("https://api.e2e.test/**", (route) => {
      apiCalls++;
      return route.abort();
    });
    await openDemo(page);
    await addItems(page, "kycklingfilé");
    await showButton(page).click();

    await expect(ideas(page).first()).toContainText("Använder: kycklingfilé");
    await expect(ideas(page).filter({ hasText: /\d+ på rea/ }).first()).toBeVisible();
    await expect(ideas(page).filter({ hasNotText: "Använder: kycklingfilé" })).toHaveCount(0);
    expect(apiCalls).toBe(0);
  });

  test("ett recept från Mina fynd i varukorgen hamnar i Veckan och på inköpslistan", async ({ page }) => {
    await openDemo(page);
    await addItems(page, "halloumi");
    await showButton(page).click();
    await expect(ideas(page).first()).toContainText("Använder: halloumi");
    const title = (await ideas(page).first().getByRole("paragraph").first().textContent())!;

    await ideas(page).first().getByRole("link").click();
    await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await transitionsDone(page);
    await tab(page, "Handla").click();
    await expect(page.getByRole("heading", { level: 1, name: "Handla" })).toBeVisible();
    await expect(page.getByText(/Halloumi/).first()).toBeVisible();
    await transitionsDone(page);

    // Veckan links it back to Mina fynd's drawer, which finds it without a search.
    await tab(page, "Veckan").click();
    await expect(page.getByRole("heading", { level: 1, name: "Veckan" })).toBeVisible();
    await transitionsDone(page);
    await page.getByRole("link", { name: title }).click();
    await expect(page).toHaveURL(/\/matlador\/\?lage=fynd&recept=/);
    await expect(page.getByRole("dialog")).toHaveAccessibleName(title);
  });
});
