import { expect, test, type Page, type Request } from "@playwright/test";
import { transitionsDone } from "./helpers";

// The demo reads public/demo-data.json, so its prices are known. At Matkällan Stockholm Vasastan the Krämig
// laxpasta's salmon is a "2 för" the recipe doesn't reach, and Prisbilla Stockholm Mariatorget, 3.2 km away,
// has it 14 kr cheaper on the shelf; its cream is on offer there. The live test runs against the mocked API
// (scripts/e2e.mjs), where nothing near is ever shown or asked for. No request leaves the test.
const LAXPASTA = "Krämig laxpasta med spenat och citron";

const dialog = (page: Page) => page.getByRole("dialog");
const ingredients = (page: Page) => dialog(page).getByRole("region", { name: "Ingredienser" });
const line = (page: Page, food: string) => ingredients(page).locator("summary").filter({ hasText: food });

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
  expect(requests).toEqual(before);
  expect(requests.filter((url) => url.includes("demo-data.json"))).toEqual([]);
});
