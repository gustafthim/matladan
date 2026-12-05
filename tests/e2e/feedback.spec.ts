import { expect, test, type Page, type Request } from "@playwright/test";
import { tab, transitionsDone } from "./helpers";

// The live store against the mocked API (scripts/e2e.mjs builds with https://api.e2e.test): one recipe of one
// lime, so the list is one row. POST /feedback is answered here too; no request leaves the test.
const RECIPES = "https://api.e2e.test/recipes**";
const FEEDBACK = "https://api.e2e.test/feedback";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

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

/** Answers the feedback route with `status`, and keeps each posted body. */
async function mockFeedback(page: Page, status: () => number): Promise<Request[]> {
  const posted: Request[] = [];
  await page.route(FEEDBACK, async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    posted.push(route.request());
    const code = status();
    await route.fulfill(
      code < 300
        ? { status: code, headers: CORS }
        : { status: code, headers: CORS, json: { error: { code: "oops", message: "Något gick fel." } } },
    );
  });
  return posted;
}

/** A live store, its one recipe in the basket, its one row in the cart, and on to "Vad det kostade". */
async function finishTheList(page: Page) {
  await page.route(RECIPES, (route) => route.fulfill({ json: { recipes: [salsa] } }));
  await page.goto("./");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();

  const ideas = page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
  await expect(ideas.first()).toBeVisible();
  await transitionsDone(page);
  await ideas.first().getByRole("link").click();
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await transitionsDone(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  await transitionsDone(page);
  await tab(page, "Handla").click();
  await expect(page.getByRole("heading", { name: "Handla" })).toBeVisible();
  await transitionsDone(page);
  const toCart = page.getByRole("button", { name: /: i korgen$/ });
  for (let left = (await toCart.count()) - 1; left >= 0; left--) {
    await toCart.first().click();
    await expect(toCart).toHaveCount(left);
  }
  await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();
  await transitionsDone(page);
  await page.getByRole("link", { name: "Se vad det kostade" }).click();
  await expect(page.getByRole("heading", { name: "Vad det kostade" })).toBeVisible();
  await transitionsDone(page);
}

const card = (page: Page) => page.getByRole("region", { name: "Hur gick handlingen?" });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("ett betyg och en kommentar skickas, tackas för och frågas inte igen samma vecka", async ({ page }) => {
  const posted = await mockFeedback(page, () => 204);
  await finishTheList(page);

  const rating = card(page).getByRole("radiogroup", { name: "Hur gick handlingen?" });
  await expect(rating.getByRole("radio")).toHaveCount(5);
  const send = card(page).getByRole("button", { name: "Skicka" });
  await expect(send).toBeDisabled();

  // Each choice is a big target and has its own name.
  const three = rating.getByRole("radio", { name: "3 av 5" });
  const box = (await three.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(48);
  expect(box.height).toBeGreaterThanOrEqual(48);

  await rating.getByRole("radio", { name: "4 av 5" }).click();
  await expect(rating.getByRole("radio", { name: "4 av 5" })).toBeChecked();
  await card(page).getByRole("textbox", { name: "Kommentar" }).fill("  Smidigt, men jag saknade fisk.  ");
  await expect(send).toBeEnabled();
  await send.click();

  await expect(page.getByRole("status").filter({ hasText: "Tack!" })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  expect(posted).toHaveLength(1);
  expect(posted[0].method()).toBe("POST");
  expect(posted[0].headers()["content-type"]).toBe("application/json");
  expect(posted[0].postDataJSON()).toEqual({
    rating: 4,
    comment: "Smidigt, men jag saknade fisk.",
    chain: "willys",
    demo: false,
  });
  // The tour's step on this view still has its link.
  await expect(page.locator('[data-tour="cook-link"]')).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Vad det kostade" })).toBeVisible();
  await expect(page.getByLabel("Vad veckan kostade")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByText("Tack!")).toHaveCount(0);
});

test("ett fel säger det, Försök igen behåller texten och skickar igen", async ({ page }) => {
  let status = 500;
  const posted = await mockFeedback(page, () => status);
  await finishTheList(page);

  await card(page).getByRole("radio", { name: "2 av 5" }).check();
  const comment = card(page).getByRole("textbox", { name: "Kommentar" });
  // The counter shows only near the cap.
  await comment.fill("a".repeat(440));
  await expect(card(page).getByText("/500")).toHaveCount(0);
  await comment.fill("a".repeat(480));
  await expect(card(page).getByText("480/500")).toBeVisible();
  await expect(comment).toHaveAttribute("maxlength", "500");
  await card(page).getByRole("button", { name: "Skicka" }).click();

  // A friendly line to read; the Worker's status, code and message only under "Visa tekniskt fel".
  const alert = card(page).getByRole("alert");
  await expect(alert).toHaveText("Vi har tekniska problem just nuVi kunde inte skicka ditt svar. Försök igen om en stund.");
  const technical = card(page).getByText("FeedbackError (HTTP 500, oops): Något gick fel.");
  await expect(technical).toBeHidden();
  await card(page).getByText("Visa tekniskt fel").click();
  await expect(technical).toBeVisible();
  const retry = card(page).getByRole("button", { name: "Försök igen" });
  await expect(retry).toBeVisible();
  await expect(comment).toHaveValue("a".repeat(480));
  await expect(card(page).getByRole("radio", { name: "2 av 5" })).toBeChecked();

  status = 204;
  await retry.click();
  await expect(page.getByRole("status").filter({ hasText: "Tack!" })).toBeVisible();
  expect(posted).toHaveLength(2);
  expect(posted[1].postDataJSON()).toEqual({ rating: 2, comment: "a".repeat(480), chain: "willys", demo: false });
});
