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
  await shopAgain(page);
}

/** The recipe from Matlådor into the empty basket, its row in the cart, and on to "Vad det kostade". */
async function shopAgain(page: Page) {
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

/** "Töm veckan" on Veckan, and back to Matlådor with the basket empty. */
async function emptyTheBasket(page: Page) {
  await page.getByRole("link", { name: "Till veckan" }).click();
  await expect(page.getByRole("heading", { name: "Planera veckan", exact: true })).toBeVisible();
  await transitionsDone(page);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Töm veckan" }).click();
  await tab(page, "Matlådor").click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
}

const bubble = (page: Page) => page.getByRole("region", { name: "Hur gick handlingen?" });
const rating = (page: Page) => bubble(page).getByRole("radiogroup", { name: "Betyg" });
const costs = (page: Page) => page.getByLabel("Vad veckan kostade");
const reckoning = (page: Page) => page.getByRole("status").filter({ hasText: "Vi beräknar priset…" });
const thanks = (page: Page) => page.getByRole("status").filter({ hasText: "Tack!" });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("Dåligt frågar vad som kunde vara bättre, skickas, tackas för, visar priset och frågas inte igen samma handling", async ({
  page,
}) => {
  const posted = await mockFeedback(page, () => 204);
  await finishTheList(page);

  // The price waits for the answer.
  await expect(reckoning(page)).toBeVisible();
  await expect(costs(page)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Matlådorna" })).toHaveCount(0);

  // Three big choices with their own words, "Hoppa över", and nothing to send before a choice.
  const choices = rating(page).getByRole("radio");
  await expect(choices).toHaveCount(3);
  for (const [index, name] of ["Dåligt", "Okej", "Bra"].entries()) {
    await expect(choices.nth(index)).toHaveAccessibleName(name);
  }
  for (const choice of await choices.all()) {
    const box = (await choice.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  const skip = bubble(page).getByRole("button", { name: "Hoppa över" });
  expect((await skip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const send = bubble(page).getByRole("button", { name: "Skicka" });
  await expect(send).toHaveCount(0);
  await expect(bubble(page).getByRole("textbox", { name: "Kommentar" })).toHaveCount(0);

  await rating(page).getByRole("radio", { name: "Dåligt" }).click();
  await expect(rating(page).getByRole("radio", { name: "Dåligt" })).toBeChecked();
  const comment = bubble(page).getByRole("textbox", { name: "Kommentar" });
  await expect(comment).toHaveAttribute("placeholder", "Vad kunde vara bättre?");
  await comment.fill("  Limen var slut.  ");
  // Choosing sent nothing; "Skicka" does.
  expect(posted).toHaveLength(0);
  await expect(reckoning(page)).toBeVisible();
  await send.click();

  await expect(thanks(page)).toBeVisible();
  await expect(thanks(page)).toBeFocused();
  await expect(bubble(page)).toHaveCount(0);
  await expect(reckoning(page)).toHaveCount(0);
  await expect(costs(page)).toBeVisible();
  expect(posted).toHaveLength(1);
  expect(posted[0].method()).toBe("POST");
  expect(posted[0].headers()["content-type"]).toBe("application/json");
  expect(posted[0].postDataJSON()).toEqual({ rating: 1, comment: "Limen var slut.", chain: "willys", demo: false });
  // The tour's step on this view still has its link.
  await expect(page.locator('[data-tour="cook-link"]')).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Vad det kostade" })).toBeVisible();
  await expect(costs(page)).toBeVisible();
  await expect(bubble(page)).toHaveCount(0);
  await expect(reckoning(page)).toHaveCount(0);
  await expect(page.getByText("Tack!")).toHaveCount(0);
});

test("Bra skickas utan kommentar", async ({ page }) => {
  const posted = await mockFeedback(page, () => 204);
  await finishTheList(page);

  // A comment written after Okej isn't sent with Bra.
  await rating(page).getByRole("radio", { name: "Okej" }).click();
  await bubble(page).getByRole("textbox", { name: "Kommentar" }).fill("Mest okej.");
  await rating(page).getByRole("radio", { name: "Bra" }).click();
  await expect(bubble(page).getByRole("textbox", { name: "Kommentar" })).toHaveCount(0);
  await bubble(page).getByRole("button", { name: "Skicka" }).click();

  await expect(thanks(page)).toBeVisible();
  expect(posted.map((request) => request.postDataJSON())).toEqual([{ rating: 5, chain: "willys", demo: false }]);
});

test("Hoppa över skickar inget och visar priset; en ny handling med tömd och fylld varukorg frågar igen", async ({
  page,
}) => {
  const posted = await mockFeedback(page, () => 204);
  await finishTheList(page);

  await bubble(page).getByRole("button", { name: "Hoppa över" }).click();
  await expect(bubble(page)).toHaveCount(0);
  await expect(costs(page)).toBeVisible();
  await expect(reckoning(page)).toHaveCount(0);
  await expect(page.getByText("Tack!")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Vad det kostade" })).toBeFocused();
  expect(posted).toHaveLength(0);

  await page.reload();
  await expect(costs(page)).toBeVisible();
  await expect(bubble(page)).toHaveCount(0);

  await emptyTheBasket(page);
  await shopAgain(page);
  await expect(bubble(page)).toBeVisible();
  await expect(reckoning(page)).toBeVisible();
  expect(posted).toHaveLength(0);
});

test("ett fel säger det, Försök igen behåller texten och skickar igen", async ({ page }) => {
  let status = 500;
  const posted = await mockFeedback(page, () => status);
  await finishTheList(page);

  await rating(page).getByRole("radio", { name: "Okej" }).check();
  const comment = bubble(page).getByRole("textbox", { name: "Kommentar" });
  // The counter shows only near the cap.
  await comment.fill("a".repeat(440));
  await expect(bubble(page).getByText("/500")).toHaveCount(0);
  await comment.fill("a".repeat(480));
  await expect(bubble(page).getByText("480/500")).toBeVisible();
  await expect(comment).toHaveAttribute("maxlength", "500");
  await bubble(page).getByRole("button", { name: "Skicka" }).click();

  // A friendly line to read; the Worker's status, code and message only under "Visa tekniskt fel".
  const alert = bubble(page).getByRole("alert");
  await expect(alert).toHaveText("Vi har tekniska problem just nuVi kunde inte skicka ditt svar. Försök igen om en stund.");
  const technical = bubble(page).getByText("FeedbackError (HTTP 500, oops): Något gick fel.");
  await expect(technical).toBeHidden();
  await bubble(page).getByText("Visa tekniskt fel").click();
  await expect(technical).toBeVisible();
  const retry = bubble(page).getByRole("button", { name: "Försök igen" });
  await expect(retry).toBeVisible();
  await expect(comment).toHaveValue("a".repeat(480));
  await expect(rating(page).getByRole("radio", { name: "Okej" })).toBeChecked();
  // The visitor answered: the price is there while the answer waits to be sent.
  await expect(costs(page)).toBeVisible();

  status = 204;
  await retry.click();
  await expect(thanks(page)).toBeVisible();
  expect(posted).toHaveLength(2);
  expect(posted[1].postDataJSON()).toEqual({ rating: 3, comment: "a".repeat(480), chain: "willys", demo: false });
});
