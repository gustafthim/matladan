import { expect, test, type Page, type Route } from "@playwright/test";

// scripts/e2e.mjs builds the app with this as NEXT_PUBLIC_RECIPES_API_URL; no request ever leaves the test.
const RECIPES = "https://recipes.e2e.test/recipes**";

const idea = (n: number) => ({
  id: `r${n}`,
  title: `Matlåda ${n}`,
  url: `https://example.test/recept/${n}`,
  source: n === 1 ? "Exempelköket" : null,
  matchedIngredients: ["kycklingfilé"],
  missingIngredients: n === 1 ? ["grädde", "lök"] : [],
});

function pageOf(page: number, count: number, hasMore: boolean) {
  const start = (page - 1) * 10;
  return {
    recipes: Array.from({ length: count }, (_, i) => idea(start + i + 1)),
    page,
    pageSize: 10,
    total: start + count + (hasMore ? 1 : 0),
    hasMore,
  };
}

async function chooseStore(page: Page) {
  await page.goto("./");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
}

test("skickar till butiksväljaren när ingen butik är vald", async ({ page }) => {
  await page.goto("./matlador/");

  await expect(page).toHaveURL(/\/matladan\/$/);
  await expect(page.getByRole("heading", { name: "Välj din matbutik" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toHaveCount(0);
});

test("skickar butikens erbjudanden och listar idéer med länk till källan", async ({ page }) => {
  const requested: URL[] = [];
  await page.route(RECIPES, (route: Route) => {
    requested.push(new URL(route.request().url()));
    return route.fulfill({ json: pageOf(1, 2, false) });
  });

  await chooseStore(page);

  const ideas = page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await expect(ideas).toHaveCount(2);

  const first = ideas.first();
  await expect(first.getByRole("link", { name: /Matlåda 1/ })).toHaveAttribute("href", "https://example.test/recept/1");
  await expect(first.getByRole("link", { name: /Matlåda 1/ })).toHaveAttribute("target", "_blank");
  await expect(first).toContainText("Från Exempelköket");
  await expect(first).toContainText("På rea kycklingfilé");
  await expect(first).toContainText("Behöver även: grädde, lök");
  await expect(page.getByRole("button", { name: "Visa fler" })).toHaveCount(0);

  expect(requested[0].searchParams.get("page")).toBe("1");
  expect(requested[0].searchParams.get("ingredients")?.split(",")).toEqual(
    expect.arrayContaining(["kycklingfilé", "laxfilé", "broccoli"]),
  );
});

test("hämtar nästa sida med Visa fler", async ({ page }) => {
  await page.route(RECIPES, (route: Route) => {
    const requestedPage = Number(new URL(route.request().url()).searchParams.get("page"));
    return route.fulfill({ json: requestedPage === 1 ? pageOf(1, 10, true) : pageOf(2, 3, false) });
  });

  await chooseStore(page);
  const ideas = page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
  await expect(ideas).toHaveCount(10);

  await page.getByRole("button", { name: "Visa fler" }).click();

  await expect(ideas).toHaveCount(13);
  await expect(ideas.last()).toContainText("Matlåda 13");
  await expect(page.getByRole("button", { name: "Visa fler" })).toHaveCount(0);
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
    return route.fulfill({ json: pageOf(1, 1, false) });
  });

  await chooseStore(page);

  const lunchboxes = page.getByRole("region", { name: "Veckans matlådor" });
  await expect(lunchboxes.getByRole("alert")).toContainText("Receptkällans kvot är slut för tillfället.");
  await page.getByRole("button", { name: "Försök igen" }).click();
  await expect(page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem")).toHaveCount(1);
});

test("säger till när inga recept matchar", async ({ page }) => {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: pageOf(1, 0, false) }));

  await chooseStore(page);

  await expect(page.getByText("Inga lunch- eller middagsrecept matchade veckans erbjudanden.")).toBeVisible();
});
