import { expect, test, type Page, type Route } from "@playwright/test";
import { pickStore } from "./helpers";

// Two deploy slots: a page that outlived two deploys finds its slot running newer code, and reloads once to
// get the app built for it (src/lib/api.ts, checkBuild). The e2e build is "e2e" (scripts/e2e.mjs).
const RECIPES = "https://api.e2e.test/recipes**";

const wok = {
  id: "r1",
  title: "Kycklingwok",
  url: "https://example.test/recept/1",
  source: null,
  description: null,
  servings: null,
  minutes: { prep: null, cook: null, total: 26 },
  rating: null,
  categories: [],
  diets: [],
  matchedIngredients: ["kycklingfilé"],
  missingIngredients: [],
  ingredients: [],
  steps: [],
  notes: [],
};

function serveBuild(page: Page, build: string) {
  return page.route(RECIPES, (route: Route) =>
    route.fulfill({
      json: { recipes: [wok] },
      headers: {
        "access-control-allow-origin": "*",
        "access-control-expose-headers": "X-Matladan-Build",
        "x-matladan-build": build,
      },
    }),
  );
}

const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");

test("en sida som överlevt två deployer laddar om sig en gång, och behåller butiken", async ({ page }) => {
  let loads = 0;
  page.on("load", () => loads++);
  await serveBuild(page, "senare");

  await page.goto("./");
  await pickStore(page, "willys", /Willys Exempelcentrum/);
  await expect(ideas(page).first()).toBeVisible();
  // The first page and the one reload: the reloaded page meets the same build and stays.
  await expect.poll(() => loads).toBe(2);
  await page.waitForTimeout(1000);
  expect(loads).toBe(2);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
});

test("samma bygge laddar inte om", async ({ page }) => {
  let loads = 0;
  page.on("load", () => loads++);
  await serveBuild(page, "e2e");

  await page.goto("./");
  await pickStore(page, "willys", /Willys Exempelcentrum/);
  await expect(ideas(page).first()).toBeVisible();
  await page.waitForTimeout(1000);
  expect(loads).toBe(1);
});
