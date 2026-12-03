import { expect, test, type Page, type Route } from "@playwright/test";
import { transitionsDone } from "./helpers";

// The demo reads public/demo-data.json, so its packs and amounts are known: Chili con carne med ris makes 5
// lunchboxes from one 500 g pack of nötfärs (100 g each), Spaghetti bolognese med nötfärs 4 from another
// (125 g each). The live test runs against the mocked API, whose offers state no pack size. No request leaves
// the test.
const CHILI = "chili-con-carne-med-ris";
const BOLOGNESE = "spaghetti-bolognese";

const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const basketButton = (page: Page) => page.getByRole("link", { name: /^Varukorg/ });
const stepper = (page: Page) => page.getByRole("dialog").getByRole("group", { name: "Antal matlådor" });
const hint = (page: Page) => page.getByRole("dialog").getByText(/blir över/);

async function chooseDemoStore(page: Page) {
  await page.goto("./");
  await page.getByRole("switch", { name: "Demo" }).click();
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("uppsala");
  await page.getByRole("button", { name: /Uppsala Centrum/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await expect(ideas(page).first()).toBeVisible();
}

/** Opens a recipe of the week in its drawer by its address, as a shared link does: it may be past "Visa fler". */
async function openRecipe(page: Page, id: string) {
  await transitionsDone(page);
  await page.goto(`./matlador/?recept=${id}`);
  await expect(stepper(page)).toBeVisible();
}

async function step(page: Page, direction: "En matlåda färre" | "En matlåda till", times: number) {
  for (let i = 0; i < times; i++) await stepper(page).getByRole("button", { name: direction }).click();
}

async function addToBasket(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: /varukorgen$/ }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "I varukorgen" })).toBeVisible();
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

test("receptlådan visar vad som blir över och ändrar till antalet som tar slut på förpackningen", async ({ page }) => {
  await chooseDemoStore(page);
  await openRecipe(page, CHILI);

  // Five lunchboxes use the 500 g pack up: nothing to say.
  await expect(stepper(page)).toContainText("5 matlådor");
  await expect(hint(page)).toHaveCount(0);

  // Three use 300 g: 200 g left, two lunchboxes more, and five use it up again.
  await step(page, "En matlåda färre", 2);
  await expect(hint(page)).toHaveText("200 g nötfärs blir över, räcker till 2 matlådor till");
  await page.getByRole("button", { name: "Ändra till 5 matlådor" }).click();
  await expect(stepper(page)).toContainText("5 matlådor");
  await expect(hint(page)).toHaveCount(0);
});

test("receptlådan räknar med varukorgen när två recept delar på en vara", async ({ page }) => {
  await chooseDemoStore(page);
  // Two bolognese take 250 g of a pack; five chili take 500 g more: 750 g of two packs, 250 g left.
  await openRecipe(page, BOLOGNESE);
  await step(page, "En matlåda färre", 2);
  await addToBasket(page);
  await closeRecipe(page);

  await openRecipe(page, CHILI);
  await expect(hint(page)).toHaveText("250 g nötfärs blir över, räcker till 2½ matlådor till");
  // A sixth chili would need a fourth can of krossade tomater: no count to suggest.
  await expect(page.getByRole("button", { name: /^Ändra till/ })).toHaveCount(0);
});

test("veckan föreslår matlådor av resten och lägger dem i varukorgen", async ({ page }) => {
  await chooseDemoStore(page);
  await openRecipe(page, CHILI);
  await step(page, "En matlåda färre", 2);
  await addToBasket(page);
  await closeRecipe(page);
  await openWeek(page);

  await page.getByText("Delade varor och rester").click();
  const mince = page.getByRole("listitem").filter({ hasText: /nötfärs blir över/ });
  await expect(mince).toContainText("200 g nötfärs blir över, räcker till 2 matlådor till av Chili con carne med ris");
  await mince.getByRole("button", { name: "Lägg till 2 matlådor av Chili con carne med ris för resten av nötfärs" }).click();

  await expect(page.getByRole("group", { name: "Antal matlådor av Chili con carne med ris" })).toContainText("5 matlådor");
  await expect(page.getByText(/nötfärs blir över/)).toHaveCount(0);
  // The calendar counts them too: the plan holds whole lunchboxes only.
  await expect(page.getByRole("region", { name: "Kalender" }).getByRole("status")).toHaveText("0 av 5 utlagda");
});

test("listan märker recepten som använder en rest och kan sortera dem först", async ({ page }) => {
  await chooseDemoStore(page);
  await expect(page.getByLabel("Sortera").getByRole("option", { name: "Använder rester först" })).toHaveCount(0);
  await expect(ideas(page).filter({ hasText: "med din rest" })).toHaveCount(0);

  await openRecipe(page, CHILI);
  await step(page, "En matlåda färre", 2);
  await addToBasket(page);
  await closeRecipe(page);

  await page.getByLabel("Sortera").selectOption({ label: "Använder rester först" });
  await expect(ideas(page).first()).toContainText("med din rest");
  const marked = (await ideas(page).allInnerTexts()).map((text) => text.includes("med din rest"));
  expect(marked[0]).toBe(true);
  // Every marked recipe before every other.
  expect(marked).toEqual([...marked].sort((a, b) => Number(b) - Number(a)));

  // Bolognese takes all 200 g left: what is bought already comes off what its lunchboxes cost.
  const bolognese = ideas(page).filter({ hasText: "Spaghetti bolognese med nötfärs" });
  await expect(bolognese).toContainText(/≈ \d+ kr\/matlåda med din rest/);
  const [usual, withRest] = [...(await bolognese.innerText()).matchAll(/≈ (\d+) kr\/matlåda/g)].map((m) => Number(m[1]));
  expect(withRest).toBeLessThan(usual);
});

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
  matchedIngredients: ["kycklingfilé"],
  missingIngredients: [],
  ingredients: [{ text: "400 g kycklingfilé", group: null, note: null, optional: false, onSale: ["kycklingfilé"] }],
  steps: [{ text: "Woka.", group: null }],
  notes: [],
};

test("med riktig data utan förpackningsstorlek visas inga rester", async ({ page }) => {
  await page.route("https://api.e2e.test/recipes**", (route: Route) =>
    route.fulfill({ json: { recipes: [wok, { ...wok, id: "r2", title: "Kycklingsallad", minutes: { ...wok.minutes, total: 15 } }] } }),
  );
  await page.goto("./");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
  await expect(ideas(page).first()).toBeVisible();

  await openRecipe(page, "r1");
  await step(page, "En matlåda färre", 1);
  await expect(hint(page)).toHaveCount(0);
  await addToBasket(page);
  await closeRecipe(page);

  await expect(ideas(page).filter({ hasText: "använder din rest" })).toHaveCount(0);
  await expect(page.getByLabel("Sortera").getByRole("option", { name: "Använder rester först" })).toHaveCount(0);

  await openWeek(page);
  await expect(page.getByText(/blir över/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Lägg till/ })).toHaveCount(0);
});
