import { expect, test, type Page, type Request } from "@playwright/test";
import { tab, transitionsDone } from "./helpers";

// The demo reads public/demo-data.json, so its prices are known. At Matkällan Stockholm Vasastan the Krämig
// laxpasta's salmon is a "2 för" the recipe doesn't reach, and Prisbilla Stockholm Mariatorget, 3.2 km away,
// has it 14 kr cheaper on the shelf; its cream is on offer there, 6 kr less. At four lunchboxes that is 20 kr,
// worth a detour ("Värt en omväg"); at one it isn't. The live test runs against the mocked API
// (scripts/e2e.mjs), where nothing near is ever shown or asked for. No request leaves the test.
const LAXPASTA = "Krämig laxpasta med spenat och citron";
const DETOUR = "Spara 20 kr på Prisbilla Mariatorget";
const AWAY = "Hos Prisbilla Mariatorget · 3,2 km";

const dialog = (page: Page) => page.getByRole("dialog");
const ingredients = (page: Page) => dialog(page).getByRole("region", { name: "Ingredienser" });
const line = (page: Page, food: string) => ingredients(page).locator("summary").filter({ hasText: food });
const detour = (page: Page) => dialog(page).getByRole("region", { name: DETOUR });
const status = (page: Page) => dialog(page).getByRole("status").filter({ hasText: /handlar/ });

/** Demo mode at Matkällan Stockholm Vasastan, on the lunchboxes. */
async function chooseVasastan(page: Page) {
  await page.goto("./");
  await page.getByRole("switch", { name: "Demo" }).click();
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("stockholm");
  await page.getByRole("button", { name: /Stockholm Vasastan/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await transitionsDone(page);
}

/** The Krämig laxpasta in the drawer, from the lunchboxes. */
async function openLaxpasta(page: Page) {
  await page.getByLabel("Sök bland matlådorna").fill("laxpasta");
  await page.getByRole("list", { name: "Matlådeidéer" }).getByRole("link", { name: LAXPASTA }).click();
  await expect(dialog(page).getByRole("heading", { name: LAXPASTA })).toBeVisible();
  await transitionsDone(page);
}

/** Opens a tab and waits for its view to settle. */
async function openTab(page: Page, label: string, heading: string) {
  await transitionsDone(page);
  await tab(page, label).click();
  await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  await transitionsDone(page);
}

/** Requests for data: the API's, or the demo's file. Pages and scripts don't count. */
function dataRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (request: Request) => {
    const url = request.url();
    if (url.startsWith("https://api.e2e.test/") || url.includes("demo-data.json")) urls.push(url);
  });
  return urls;
}

test("i demoläget säger receptet vilka varor som är billigare i butiker nära", async ({ page }) => {
  const requests = dataRequests(page);
  await page.goto("./");
  await page.getByRole("switch", { name: "Demo" }).click();
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("stockholm");
  await page.getByRole("button", { name: /Stockholm Vasastan/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await transitionsDone(page);
  const before = requests.length;

  await page.getByLabel("Sök bland matlådorna").fill("laxpasta");
  await page.getByRole("list", { name: "Matlådeidéer" }).getByRole("link", { name: LAXPASTA }).click();
  await expect(dialog(page).getByRole("heading", { name: LAXPASTA })).toBeVisible();

  await expect(dialog(page).getByText(/^≈ \d+ kr\/matlåda med [12] butik(er)? nära$/)).toBeVisible();
  // A shelf price there below the price here: no "Rea" in front of it.
  await expect(line(page, "laxfilé")).toContainText("14 kr billigare hos Prisbilla Mariatorget · 3,2 km");
  await expect(line(page, "laxfilé")).not.toContainText(/Rea\s*14 kr billigare/);
  // An offer there.
  await expect(line(page, "matlagningsgrädde")).toContainText(/Rea\s*\d+ kr billigare hos Prisbilla Mariatorget · 3,2 km/);
  // The neighbours come from the demo data the week already loaded: the recipe asks for nothing more.
  expect(requests.slice(before)).toEqual([]);
  expect(requests.filter((url) => url.startsWith("https://api.e2e.test/"))).toEqual([]);
});

test("med riktig data syns inget om butiker nära, och inget mer hämtas", async ({ page }) => {
  const requests = dataRequests(page);
  await page.route("https://api.e2e.test/recipes**", (route) =>
    route.fulfill({
      json: {
        recipes: [
          {
            id: "r1",
            title: "Kycklingwok",
            url: "https://example.test/recept/1",
            source: null,
            description: null,
            servings: "4 portioner",
            minutes: { prep: null, cook: null, total: 20 },
            rating: null,
            categories: [],
            diets: [],
            matchedIngredients: ["kycklingfilé"],
            missingIngredients: [],
            ingredients: [{ text: "400 g kycklingfilé", group: null, note: null, optional: false, onSale: ["kycklingfilé"] }],
            steps: [],
            notes: [],
          },
        ],
      },
    }),
  );
  await page.goto("./");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
  const first = page.getByRole("list", { name: "Matlådeidéer" }).getByRole("link", { name: "Kycklingwok" });
  await expect(first).toBeVisible();
  await transitionsDone(page);
  const before = [...requests];

  await first.click();
  await expect(dialog(page).getByRole("heading", { name: "Kycklingwok" })).toBeVisible();
  await expect(ingredients(page)).toContainText("kycklingfilé");
  await expect(dialog(page)).not.toContainText("billigare hos");
  await expect(dialog(page)).not.toContainText("nära");
  await expect(dialog(page).getByRole("button", { name: "Handla där också" })).toHaveCount(0);
  await expect(dialog(page)).not.toContainText("Spara");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes("detours")))).toEqual([]);
  expect(requests).toEqual(before);
  expect(requests.filter((url) => url.includes("demo-data.json"))).toEqual([]);
});

test("Värt en omväg: ett förslag när en butik nära sparar nog, och Inte nu döljer det veckan ut", async ({ page }) => {
  await chooseVasastan(page);
  await openLaxpasta(page);

  // At four lunchboxes Prisbilla saves 20 kr: the card, with the lines it saves on and the way there.
  await expect(detour(page)).toBeVisible();
  await expect(detour(page)).toContainText("3,2 km från din butik");
  await expect(detour(page).getByRole("listitem")).toHaveText([/^Laxfilé\s*−14 kr$/, /^Matlagningsgrädde 15 %\s*−6 kr$/]);
  await expect(detour(page).getByRole("button", { name: "Handla där också" })).toBeVisible();

  // At one lunchbox it saves 5 kr: not worth the walk. Back at four, it is.
  const fewer = dialog(page).getByRole("button", { name: "En matlåda färre" });
  for (let step = 0; step < 3; step++) await fewer.click();
  await expect(dialog(page).getByRole("group", { name: "Antal matlådor" })).toContainText("1 matlåda");
  await expect(detour(page)).toHaveCount(0);
  const more = dialog(page).getByRole("button", { name: "En matlåda till" });
  for (let step = 0; step < 3; step++) await more.click();
  await expect(detour(page)).toBeVisible();

  // "Inte nu": the card goes, the focus moves on to the ingredients, and the lines under them stay.
  await detour(page).getByRole("button", { name: "Inte nu" }).click();
  await expect(detour(page)).toHaveCount(0);
  await expect(ingredients(page).locator("summary").first()).toBeFocused();
  await expect(line(page, "laxfilé")).toContainText("14 kr billigare hos Prisbilla Mariatorget · 3,2 km");

  // Remembered: after a reload the drawer opens again, without the card.
  await page.reload();
  await expect(dialog(page).getByRole("heading", { name: LAXPASTA })).toBeVisible();
  await expect(line(page, "laxfilé")).toContainText("14 kr billigare hos Prisbilla Mariatorget");
  await expect(detour(page)).toHaveCount(0);
});

test("Handla där också: bekräftelsen, varorna under butiken i Handla, och Ångra tar tillbaka dem", async ({ page }) => {
  // A long journey through the recipe, Handla, Veckan and back: past 30 s on CI's iPhone.
  test.slow();
  await chooseVasastan(page);
  await openLaxpasta(page);
  // In the basket, which closes the drawer into Handla; open the recipe again for the card.
  await dialog(page).getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(dialog(page)).toBeHidden();
  await openLaxpasta(page);
  await transitionsDone(page);

  await detour(page).getByRole("button", { name: "Handla där också" }).click();
  await expect(detour(page)).toHaveCount(0);
  await expect(dialog(page).getByText("Du handlar också på Prisbilla Mariatorget", { exact: true })).toBeVisible();
  await expect(dialog(page).getByRole("button", { name: "Ångra" })).toBeFocused();
  await expect(status(page)).toHaveText(
    "Du handlar också på Prisbilla Mariatorget. I Handla står 2 varor under Prisbilla Mariatorget.",
  );

  // In Handla the salmon and the cream are under Prisbilla, at its prices; the rest is where it was.
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await openTab(page, "Handla", "Handla");
  const away = page.getByRole("region", { name: AWAY });
  await expect(away.getByRole("listitem")).toHaveCount(2);
  await expect(away.getByRole("listitem").first()).toContainText("Laxfilé");
  await expect(away.getByRole("listitem").first()).toContainText("92,90 kr");
  await expect(away.getByRole("listitem").nth(1)).toContainText("Matlagningsgrädde 15 %");
  await expect(away.getByRole("listitem").nth(1)).toContainText("Rea");
  await expect(page.getByRole("region", { name: "Fisk & skaldjur" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Mejeri, ost & ägg" })).not.toContainText("Matlagningsgrädde");
  // The week's cost counts them at Prisbilla's prices, and what the detour saves is saved.
  await expect(page.getByText(/^Totalt/)).toHaveText(/^Totalt 266 kr · du sparar 3[23] kr$/);

  // A row there goes in the cart as any other.
  await away.getByRole("button", { name: "Laxfilé: i korgen" }).click();
  await expect(page.getByText("1 av 9 klara")).toBeVisible();
  await expect(away.getByRole("listitem")).toHaveCount(1);

  // The week counts them at Prisbilla's prices too.
  await openTab(page, "Veckan", "Planera veckan");
  await expect(page.getByRole("definition").first()).toHaveText("266 kr");

  // Ångra in the recipe: the focus goes back to "Handla där också", and Handla has every row at Matkällan again.
  await openTab(page, "Matlådor", "Veckans matlådor");
  await openLaxpasta(page);
  await dialog(page).getByRole("button", { name: "Ångra" }).click();
  await expect(detour(page).getByRole("button", { name: "Handla där också" })).toBeFocused();
  await expect(status(page)).toHaveText("Du handlar inte på Prisbilla Mariatorget.");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await openTab(page, "Handla", "Handla");
  await expect(page.getByRole("region", { name: AWAY })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Mejeri, ost & ägg" })).toContainText("Matlagningsgrädde 15 %");
  await expect(page.getByText(/^Totalt/)).toHaveText("Totalt 286 kr · du sparar 12 kr");
  await expect(page.getByText("1 av 9 klara")).toBeVisible();
});
