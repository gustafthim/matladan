import { expect, test, type Page, type Route } from "@playwright/test";
import { transitionsDone } from "./helpers";

// The live tests run against the mocked API (scripts/e2e.mjs builds with https://api.e2e.test) and the mock offers
// of src/lib/offers/mock.ts, where a lime costs 6 kr and is "3 för 10". The demo test reads public/demo-data.json.
// No request leaves the test.
const RECIPES = "https://api.e2e.test/recipes**";

const salsa = {
  id: "salsa",
  title: "Limesalsa",
  url: "https://example.test/recept/salsa",
  source: "Exempelköket",
  description: null,
  servings: "4 portioner",
  minutes: { prep: null, cook: null, total: 10 },
  rating: null,
  categories: ["Lunch"],
  diets: [],
  matchedIngredients: ["lime"],
  missingIngredients: [],
  ingredients: [{ text: "1 lime", group: null, note: null, optional: false, onSale: ["lime"] }],
  steps: [{ text: "Pressa limen.", group: null }],
  notes: [],
};

const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const basketButton = (page: Page) => page.getByRole("link", { name: /^Varukorg/ });
const lime = (page: Page) => page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: /Lime/ }) });

async function chooseLiveStore(page: Page) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes: [salsa] } }));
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

async function addFirstRecipe(page: Page) {
  await expect(ideas(page).first()).toBeVisible();
  await transitionsDone(page);
  await ideas(page).first().getByRole("link").click();
  await expect(page.getByRole("dialog").getByRole("group", { name: "Antal matlådor" })).toBeVisible();
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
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
  await transitionsDone(page);
}

test("ett flerköp som veckan inte når räknas till ordinarie pris, och föreslår hela när det är billigare", async ({
  page,
}) => {
  await chooseLiveStore(page);
  await expect(ideas(page).first()).toBeVisible();
  await transitionsDone(page);
  await ideas(page).first().getByRole("link").click();
  // The drawer shows the chain's multi-buy, not its 10 kr as the price of one lime.
  const ingredients = page.getByRole("region", { name: "Ingredienser" });
  await ingredients.getByText("1 lime").click();
  const offer = page.getByRole("list", { name: "Erbjudanden för 1 lime" });
  await expect(offer).toContainText("3 för 10 kr");
  await expect(offer).not.toContainText("10,00 kr");
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await transitionsDone(page);
  await page.keyboard.press("Escape");

  // Four lunchboxes need one lime: 6 kr, at the usual price, nothing saved.
  await openWeek(page);
  await openShopping(page);
  await expect(lime(page)).toContainText("1 × Lime");
  await expect(lime(page)).toContainText("3 för 10 kr");
  await expect(lime(page)).toContainText("Du behöver 1, ordinarie pris");
  // Every row has a price here, the lime only: the total is exact.
  await expect(page.getByText(/^Totalt/)).toHaveText("Totalt 6 kr");
  await expect(page.getByText("Kolla priset på hyllan. Kedjornas kampanjdata kan vara fel.")).toBeVisible();

  // Eight need two, 12 kr: three for 10 kr cost less.
  await page.getByRole("link", { name: "← Veckan" }).click();
  await expect(page.getByRole("heading", { name: "Veckan", exact: true })).toBeVisible();
  const stepper = page.getByRole("group", { name: "Antal matlådor av Limesalsa" });
  for (let i = 0; i < 4; i++) await stepper.getByRole("button", { name: "En matlåda till" }).click();
  await expect(stepper).toContainText("8");
  await openShopping(page);
  await expect(lime(page)).toContainText("3 × Lime");
  await expect(lime(page)).toContainText("Ta 3, billigare än 2 styck");
  await expect(page.getByText(/^Totalt/)).toHaveText("Totalt 10 kr · du sparar 2 kr");
});

test("när allt är klart visar en egen vy vad det kostade, exakt i demoläget och utan det som fanns hemma", async ({
  page,
}) => {
  // A demo week is many rows to tick: slow WebKit on CI needs the time. Under reduced motion each row fades
  // instead of sliding and closing, and the check is there without drawing.
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await chooseDemoStore(page);
  await addFirstRecipe(page);
  await openWeek(page);
  await openShopping(page);

  // One row at home, by the button under its details; the rest in the cart.
  await page.getByRole("button", { name: /^Mer om / }).first().click();
  await page.getByRole("button", { name: "Hemma", exact: true }).click();
  await expect(page.getByText(/^Hemma \(1\)$/)).toBeVisible();
  const total = (await page.getByText(/^Totalt \d+/).textContent())!.match(/^Totalt ([\d\s]+ kr)/)![1];

  const boxes = page.getByRole("checkbox");
  for (let left = (await boxes.count()) - 1; left >= 0; left--) {
    await boxes.first().click();
    await expect(boxes).toHaveCount(left);
  }
  await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();

  await transitionsDone(page);
  await page.getByRole("link", { name: "Se vad det kostade" }).click();
  await expect(page.getByRole("heading", { name: "Vad det kostade" })).toBeVisible();
  await expect(page).toHaveURL(/\/matlador\/klart\/$/);
  const summary = page.getByLabel("Vad veckan kostade");
  await expect(summary).toContainText(`Totalt${total}`);
  await expect(summary).toContainText("Per matlåda");
  await expect(summary).not.toContainText("≈");
  await expect(page.getByText("1 vara hade du hemma")).toBeVisible();
  const recipes = page.getByRole("region", { name: "Matlådorna" }).getByRole("listitem");
  await expect(recipes).toHaveCount(1);
  await expect(recipes.first()).toContainText(/\d+ matlådor/);
  await expect(recipes.first()).toContainText(total);
  const perBox = (await summary.getByText("Per matlåda").locator("..").getByRole("definition").textContent())!;

  // The week counts the same, without what was at home.
  await transitionsDone(page);
  await page.getByRole("link", { name: "Till veckan" }).click();
  await expect(page.getByRole("heading", { name: "Veckan", exact: true })).toBeVisible();
  const week = page.getByLabel("Veckans kostnad");
  await expect(week).toContainText(`Veckan kostar${total}`);
  await expect(week).toContainText(`Per matlåda${perBox}`);
});
