import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { pickStore, tab, transitionsDone } from "./helpers";

// Runs against the mocked API (scripts/e2e.mjs builds with https://api.e2e.test) and the mock offers of
// src/lib/offers/mock.ts, where a lime is "3 för 10" and paprika is on offer. No request leaves the test.
const RECIPES = "https://api.e2e.test/recipes**";

const line = (text: string, onSale: string[] = []) => ({ text, group: null, note: null, optional: false, onSale });

// Four rows on the shopping list: the lime and the paprika on offer, the onion and the coriander without.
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
  matchedIngredients: ["lime", "paprika"],
  missingIngredients: ["rödlök", "koriander"],
  ingredients: [line("1 lime", ["lime"]), line("1 paprika", ["paprika"]), line("1 rödlök"), line("1 kruka koriander")],
  steps: [{ text: "Pressa limen.", group: null }],
  notes: [],
};

// These tests start like a first visit: without the "tour seen" the config seeds for every other test.
test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes: [salsa] } }));
});

const bubble = (page: Page) => page.getByRole("dialog", { name: "Guide" });
const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const progress = (page: Page) => page.getByRole("status").filter({ hasText: /klara$/ });
const firstRow = (page: Page) => page.locator('li[data-side="list"]').first();

/** The bubble shows this step, whole and inside the screen. */
async function expectStep(page: Page, text: string | RegExp) {
  await expect(bubble(page)).toContainText(text);
  await transitionsDone(page);
  await expectOnScreen(page, bubble(page));
}

async function expectOnScreen(page: Page, locator: Locator) {
  const box = await locator.boundingBox();
  const screen = page.viewportSize();
  expect(box && screen).toBeTruthy();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(screen!.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(screen!.height);
}

/** No tint around the ring: the rest of the list doesn't look disabled. */
async function expectUntinted(page: Page) {
  await expect(page.locator("[data-tour-tint]")).toHaveCSS("box-shadow", "none");
}

/**
 * Every row button on screen, above the tab bar and the undo bar, is what a tap at its middle hits: no tint
 * layer and no bubble over it.
 */
async function expectRowButtonsFree(page: Page) {
  await transitionsDone(page);
  const { free, covered } = await page.evaluate(() => {
    const undo = [...document.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Ångra");
    const floor = Math.min(
      document.querySelector("[data-tab-bar]")?.getBoundingClientRect().top ?? innerHeight,
      undo?.parentElement?.getBoundingClientRect().top ?? innerHeight,
    );
    const free: string[] = [];
    const covered: string[] = [];
    for (const button of document.querySelectorAll<HTMLElement>('li[data-side="list"] button[data-choice]')) {
      const box = button.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (box.height === 0 || y < 0 || y > floor) continue;
      const hit = document.elementFromPoint(x, y);
      const name = button.getAttribute("aria-label") ?? "";
      if (hit && button.contains(hit)) free.push(name);
      else covered.push(`${name} under ${hit?.outerHTML.slice(0, 80)}`);
    }
    return { free, covered };
  });
  expect(covered).toEqual([]);
  expect(free.length).toBeGreaterThan(0);
}

async function next(page: Page) {
  await bubble(page).getByRole("button", { name: /^(Nästa|Klar)$/ }).click();
}

async function chooseStore(page: Page) {
  await pickStore(page, "willys", /Willys Exempelcentrum/);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await expect(ideas(page).first()).toBeVisible();
  await transitionsDone(page);
}

async function openRecipe(page: Page) {
  await transitionsDone(page);
  await ideas(page).first().getByRole("link").click();
  await expect(page.getByRole("dialog", { name: "Limesalsa" })).toBeVisible();
}

/** Puts the salsa in the basket without the tour, as a visitor who skipped it. */
async function addSalsa(page: Page) {
  await openRecipe(page);
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(page.getByRole("dialog", { name: "Limesalsa" })).toBeHidden();
}

async function open(page: Page, label: string, heading: string) {
  await transitionsDone(page);
  await tab(page, label).click();
  await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
}

/** Presses a row's button: "Hemma" or "I korgen" on the first row still on the list. */
async function press(page: Page, choice: "hemma" | "i korgen") {
  await transitionsDone(page);
  await firstRow(page).getByRole("button", { name: new RegExp(`: ${choice}$`) }).click();
}

/** Drags the first row on the list sideways with the mouse, as a finger would: right to the cart, left home. */
async function swipe(page: Page, way: "right" | "left") {
  // Not while a row marked just before is still on its way: the rows under it move up when it is gone.
  await expect(page.locator("li[data-phase=leaving]")).toHaveCount(0);
  const row = firstRow(page);
  await row.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await transitionsDone(page);
  await row.hover({ trial: true });
  const box = (await row.boundingBox())!;
  const y = box.y + 28;
  const share = way === "right" ? 0.7 : -0.7;
  const x = share > 0 ? box.x + 40 : box.x + box.width * 0.7;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++) {
    await page.mouse.move(x + (box.width * share * step) / 10, y);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

test("turen går från startsidan till Laga med riktiga tryck, och varje vara markeras på vägen", async ({ page }) => {
  test.slow();
  await page.goto("./");
  await expectStep(page, "Sök på din butik.");
  // A step that waits for the visitor has no "Nästa": doing it is the way on.
  await expect(bubble(page).getByRole("button", { name: "Nästa" })).toHaveCount(0);
  await chooseStore(page);

  await expectStep(page, "Tryck på en av veckans matlådor, gjorda av dina erbjudanden.");
  await openRecipe(page);

  await expectStep(page, "Välj hur många matlådor.");
  // The ring and the tint take no taps: the stepper under them works.
  const stepper = page.getByRole("group", { name: "Antal matlådor" });
  await stepper.getByRole("button", { name: "En matlåda till" }).click();
  await expect(stepper).toContainText("5 matlådor");
  await next(page);

  await expectStep(page, "Lägg i varukorgen.");
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();

  // The drawer closes once the lunchboxes are in the basket, and the step points at the tab.
  await expect(page.getByRole("dialog", { name: "Limesalsa" })).toBeHidden();
  await expectStep(page, "Tryck här och se veckan.");
  await open(page, "Veckan", "Veckan");

  await expectStep(page, "Lägg matlådorna på dagar, eller tryck Fyll veckan.");
  await next(page);

  await expectStep(page, "Tryck Handla när du ska handla.");
  await open(page, "Handla", "Handla");

  // Handla: each way to mark a row, by its button or by a swipe, moves the tour on.
  await expectStep(page, "Tryck Hemma, eller svep åt vänster, på det du redan har hemma.");
  await expectUntinted(page);
  await press(page, "hemma");
  await expectStep(page, "Tryck I korgen, eller svep åt höger, när varan ligger i korgen.");
  await expectUntinted(page);
  await swipe(page, "right");
  await expectStep(page, "Erbjudanden som 3 för 10 står på raden, men kolla priset på hyllan.");
  await next(page);

  // Then every row must be marked: the step stays until the list is done.
  await expectStep(page, "Markera alla varor, hemma eller i korgen, så är du klar.");
  await expect(bubble(page).getByRole("button", { name: /^(Nästa|Klar)$/ })).toHaveCount(0);
  await expect(progress(page)).toHaveText("2 av 4 klara");
  // The rows to mark are plain and free to tap, the bubble above them. Scrolled down, with no room left above
  // the progress line, the bubble steps aside rather than over the rows, and comes back on the way up.
  await expectUntinted(page);
  await expectRowButtonsFree(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator("[data-tour-bubble]")).toBeHidden();
  await expectRowButtonsFree(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expectStep(page, "Markera alla varor");
  await press(page, "i korgen");
  await expect(progress(page)).toHaveText("3 av 4 klara");
  await swipe(page, "left");
  await expect(progress(page)).toHaveText("4 av 4 klara");
  await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();

  await expectStep(page, "Tryck här och se vad veckan kostade.");
  await transitionsDone(page);
  await page.getByRole("link", { name: "Se vad det kostade" }).click();
  await expect(page.getByRole("heading", { name: "Vad det kostade" })).toBeVisible();

  await expectStep(page, "Tryck Laga mat när du ska laga matlådorna.");
  await transitionsDone(page);
  await page.getByRole("link", { name: "Laga mat" }).click();
  await expect(page.getByRole("heading", { name: "Laga", exact: true })).toBeVisible();

  await expectStep(page, "Hemma hittar du recepten här.");
  await expect(bubble(page).getByRole("button", { name: "Klar" })).toBeVisible();
  await next(page);
  await expect(bubble(page)).toHaveCount(0);

  // Done for good: not after a reload, and not on any view.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Laga", exact: true })).toBeVisible();
  for (const [label, heading] of [
    ["Matlådor", "Veckans matlådor"],
    ["Veckan", "Veckan"],
    ["Handla", "Handla"],
  ]) {
    await open(page, label, heading);
    await transitionsDone(page);
    await expect(bubble(page)).toHaveCount(0);
  }
});

test("tonen lämnar sökträffarna klara medan man väljer butik", async ({ page }) => {
  await page.goto("./");
  await expectStep(page, "Sök på din butik.");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  const result = page.getByRole("button", { name: /Willys Exempelcentrum/ });
  await expect(result).toBeVisible();

  // The tint's clear box takes in the results the search opened, not only the field.
  const [hole, list] = await Promise.all([
    page.locator("[data-tour-tint]").boundingBox(),
    page.getByRole("list", { name: "Sökresultat" }).boundingBox(),
  ]);
  expect(hole!.y).toBeLessThanOrEqual(list!.y);
  expect(hole!.y + hole!.height).toBeGreaterThanOrEqual(list!.y + list!.height);
  expect(hole!.x).toBeLessThanOrEqual(list!.x);
  expect(hole!.x + hole!.width).toBeGreaterThanOrEqual(list!.x + list!.width);

  await result.click();
  await expectStep(page, "Tryck på en av veckans matlådor, gjorda av dina erbjudanden.");
});

test("en lista som blir klar redan under Hemma-steget går vidare till vad det kostade", async ({ page }) => {
  await page.goto("./");
  await bubble(page).getByRole("button", { name: "Hoppa över guiden" }).click();
  await chooseStore(page);
  await addSalsa(page);
  // The tour where "Tryck Handla" waits, as a visitor who has taken it this far.
  await page.evaluate(() => {
    localStorage.setItem("matladan:tour:v1", "shop");
    localStorage.setItem("matladan:tour:intros:v1", "{}");
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await open(page, "Handla", "Handla");

  await expectStep(page, "Tryck Hemma");
  for (let left = 4; left > 0; left--) await press(page, "i korgen");
  await expect(progress(page)).toHaveText("4 av 4 klara");
  await expectStep(page, "Tryck här och se vad veckan kostade.");
});

test("Hoppa över stänger turen för gott, och Visa guiden startar den igen", async ({ page }) => {
  await page.goto("./");
  await expectStep(page, "Sök på din butik.");
  await bubble(page).getByRole("button", { name: "Hoppa över guiden" }).click();
  await expect(bubble(page)).toHaveCount(0);

  await page.reload();
  await chooseStore(page);
  await expect(bubble(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Visa guiden" }).click();
  await expect(page).toHaveURL(/\/matladan\/$/);
  await expectStep(page, "Sök på din butik.");
  // The bubble has the focus, and Escape ends the tour as "Hoppa över" does.
  await expect(bubble(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(bubble(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "matlådan" })).toBeVisible();
  await transitionsDone(page);
  await expect(bubble(page)).toHaveCount(0);
});

test("bubblan ligger ovanför receptlådan, inom skärmen, och Escape där stänger bara turen", async ({ page }) => {
  await page.goto("./");
  await chooseStore(page);
  await openRecipe(page);
  await expectStep(page, "Välj hur många matlådor.");

  // In the top layer above the modal drawer: the bubble is what is under its own middle, and it takes taps.
  const onTop = await bubble(page).evaluate((element) => {
    const box = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
  });
  expect(onTop).toBe(true);
  await next(page);
  await expectStep(page, "Lägg i varukorgen.");

  // Escape in the bubble skips the tour and leaves the drawer open.
  await bubble(page).focus();
  await page.keyboard.press("Escape");
  await expect(bubble(page)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Limesalsa" })).toBeVisible();
});

test("Handlas steg visas första gången Handla öppnas, också när turen hoppades över", async ({ page }) => {
  // A whole week from the basket to Klart, every step a real tap: in WebKit it takes about 30s.
  test.slow();
  await page.goto("./");
  await bubble(page).getByRole("button", { name: "Hoppa över guiden" }).click();
  await chooseStore(page);
  await addSalsa(page);
  await open(page, "Veckan", "Veckan");
  await expect(bubble(page)).toHaveCount(0);

  await open(page, "Handla", "Handla");
  await expectStep(page, "Tryck Hemma, eller svep åt vänster");
  await next(page);
  await expectStep(page, "Tryck I korgen, eller svep åt höger");
  // Doing it is a way on too: the row goes in the cart.
  await page.getByRole("button", { name: /^Lime.*: i korgen$/ }).click();
  await expectStep(page, "kolla priset på hyllan.");
  await next(page);
  // The intro ends with the list: when every row is marked, it is done.
  await expectStep(page, "Markera alla varor, hemma eller i korgen, så är du klar.");
  for (let left = 3; left > 0; left--) await press(page, "hemma");
  await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();
  await expect(bubble(page)).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Handla" })).toBeVisible();
  await transitionsDone(page);
  await expect(bubble(page)).toHaveCount(0);

  // Laga's step shows on its first visit too, once.
  await open(page, "Laga", "Laga");
  await expectStep(page, "Hemma hittar du recepten här.");
  await next(page);
  await expect(bubble(page)).toHaveCount(0);
});
