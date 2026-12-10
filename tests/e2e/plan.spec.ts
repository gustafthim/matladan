import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { finger } from "./finger";
import { pickStore, tab, transitionsDone } from "./helpers";

// The live flow runs against the mocked API (scripts/e2e.mjs builds with https://api.e2e.test) and the mock offers of
// src/lib/offers/mock.ts; the demo flow reads public/demo-data.json. No request leaves the test.
const RECIPES = "https://api.e2e.test/recipes**";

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
  matchedIngredients: ["kycklingfilé", "broccoli"],
  missingIngredients: ["soja"],
  ingredients: [
    { text: "400 g kycklingfilé", group: null, note: null, optional: false, onSale: ["kycklingfilé"] },
    { text: "1 broccoli", group: null, note: null, optional: false, onSale: ["broccoli"] },
    { text: "2 msk soja", group: null, note: null, optional: false, onSale: [] },
    { text: "chili", group: null, note: null, optional: true, onSale: [] },
  ],
  steps: [{ text: "Woka allt i fem minuter.", group: null }],
  notes: [],
};

const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const progress = (page: Page) => page.getByRole("status").filter({ hasText: /klara$/ });
const inCart = (page: Page) => page.getByText(/^I korgen \(\d+\)$/);
const atHome = (page: Page) => page.getByText(/^Hemma \(\d+\)$/);

// Veckan's planner (WeekPlanner.tsx): the days with their slots, and the basket's lunchboxes in stacks.
const planner = (page: Page) => page.getByRole("region", { name: "Kalender" });
const placedCount = (page: Page) => planner(page).getByRole("status");
/** A stack, by its recipe: "Kycklingwok 4 kvar". */
const stack = (page: Page, title: string) =>
  planner(page)
    .getByRole("list", { name: "Matlådor att lägga ut" })
    .getByRole("button", { name: new RegExp(`^${title} `) });
/** A slot, by its day and meal: "Måndag lunch, tom" or "Måndag lunch, Kycklingwok". */
const slot = (page: Page, label: string) => planner(page).getByRole("button", { name: new RegExp(`^${label}, `) });

/** The middle of an element on the screen, where a finger or the mouse holds it. */
async function middle(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Where a drag starts and ends, with `day` (the slot) scrolled into the clear: below the top of the screen and above
 * the stacks' sheet, where a drag scrolls the week (useDragToSlot.ts) and the slot would move under the pointer.
 */
async function ends(day: Locator, from: Locator, to: Locator) {
  await day.evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().top - 120));
  return { start: await middle(from), end: await middle(to) };
}

/**
 * The points a drag moves through: a little up from where it starts, far enough to count as a move, then straight
 * to where it ends. No point on the way lies where a drag scrolls the week, so the page holds still under it.
 */
function path(start: { x: number; y: number }, end: { x: number; y: number }) {
  return [{ x: start.x, y: start.y - 12 }, end];
}

/**
 * A finger holding `from` until it lifts, then dragging it onto `to`, as pointer events: Playwright's touchscreen
 * only taps. With `hold` false the finger moves at once, which scrolls the page instead.
 */
async function touchDrag(page: Page, day: Locator, from: Locator, to: Locator, hold = true) {
  const { start, end } = await ends(day, from, to);
  const touch = { pointerId: 7, pointerType: "touch", isPrimary: true, button: 0, buttons: 1 };
  await from.dispatchEvent("pointerdown", { ...touch, clientX: start.x, clientY: start.y });
  // Held past HOLD_MS (useDragToSlot.ts), the lunchbox lifts.
  if (hold) await page.waitForTimeout(450);
  for (const { x, y } of path(start, end)) {
    await from.dispatchEvent("pointermove", { ...touch, clientX: x, clientY: y });
  }
  await from.dispatchEvent("pointerup", { ...touch, buttons: 0, clientX: end.x, clientY: end.y });
}

/** The mouse pressing `from` and dragging it onto `to`: a mouse drags as soon as it moves. */
async function mouseDrag(page: Page, day: Locator, from: Locator, to: Locator) {
  const { start, end } = await ends(day, from, to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const { x, y } of path(start, end)) await page.mouse.move(x, y);
  await page.mouse.up();
}

async function chooseLiveStore(page: Page, recipes: unknown[]) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes } }));
  await page.goto("./");
  await pickStore(page, "willys", /Willys Exempelcentrum/);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
}

async function chooseDemoStore(page: Page) {
  await page.goto("./");
  await page.getByRole("switch", { name: "Demo" }).click();
  await pickStore(page, "uppsala", /Uppsala Centrum/);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
}

/** Opens the first recipe of the list in its drawer. */
async function openFirstRecipe(page: Page) {
  await expect(ideas(page).first()).toBeVisible();
  await transitionsDone(page);
  await ideas(page).first().getByRole("link").click();
  await expect(page.getByRole("dialog").getByRole("group", { name: "Antal matlådor" })).toBeVisible();
}

/** Closes the recipe drawer, which covers the tab bar while it is open. */
/** "Lägg i varukorgen", which closes the recipe drawer. */
async function addToBasket(page: Page) {
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function openWeek(page: Page) {
  await transitionsDone(page);
  await tab(page, "Veckan").click();
  await expect(page.getByRole("heading", { name: "Planera veckan" })).toBeVisible();
  await transitionsDone(page);
}

async function openShopping(page: Page) {
  await transitionsDone(page);
  // The week's own way on, not the tab.
  await page.getByRole("main").getByRole("link", { name: "Handla" }).click();
  await expect(page.getByRole("heading", { name: "Handla" })).toBeVisible();
}

test("räknar om mängderna för 14 matlådor och planerar veckan med veckans erbjudanden", async ({ page }) => {
  await chooseLiveStore(page, [wok]);
  await expect(tab(page, "Veckan")).toHaveAccessibleName("Veckan");
  await openFirstRecipe(page);

  const stepper = page.getByRole("group", { name: "Antal matlådor" });
  await expect(stepper).toContainText("4 matlådor");
  await expect(page.getByRole("region", { name: "Ingredienser" })).toContainText("400 g kycklingfilé");
  for (let i = 0; i < 10; i++) await stepper.getByRole("button", { name: "En matlåda till" }).click();
  await expect(stepper).toContainText("14 matlådor");
  const ingredients = page.getByRole("region", { name: "Ingredienser" });
  await expect(ingredients).toContainText("1 400 g kycklingfilé");
  await expect(ingredients).toContainText("3½ broccoli");
  await expect(ingredients).toContainText("7 msk soja");

  await addToBasket(page);
  await expect(tab(page, "Handla")).toHaveAccessibleName("Handla, 14 matlådor");

  await openWeek(page);
  // Only the offers have a price with real data: the totals are theirs, and marked as an estimate.
  const summary = page.getByLabel("Veckans kostnad");
  await expect(summary).toContainText("Reavarorna kostar");
  await expect(summary).toContainText("≈ 104 kr");
  await expect(summary).toContainText("Du sparar");
  await expect(summary).toContainText("≈ 40 kr");
  await expect(summary).not.toContainText("Per matlåda");

  await expect(placedCount(page)).toHaveText("0 av 14 utlagda");
  await stack(page, "Kycklingwok").click();
  await slot(page, "Måndag lunch").click();
  await expect(placedCount(page)).toHaveText("1 av 14 utlagda");
  await planner(page).getByRole("button", { name: "Fyll veckan" }).click();
  await expect(placedCount(page)).toHaveText("14 av 14 utlagda");
  await expect(planner(page).getByRole("button", { name: "Fyll veckan" })).toHaveCount(0);
  // A slot shows the lunchbox it eats, and the empty stack says so.
  await expect(slot(page, "Söndag middag")).toHaveAccessibleName("Söndag middag, Kycklingwok");
  await expect(slot(page, "Söndag middag")).toContainText("Kycklingwok");
  await expect(stack(page, "Kycklingwok")).toHaveAccessibleName("Kycklingwok Slut");
  await expect(stack(page, "Kycklingwok")).toHaveText("KycklingwokSlut");
  await expect(stack(page, "Kycklingwok")).toBeDisabled();

  await openShopping(page);
  await expect(progress(page)).toHaveText("0 av 3 klara");
  await expect(page.getByRole("listitem").filter({ hasText: "Kycklingfilé" })).toContainText("1 400 g");
  await page.getByRole("button", { name: "Kycklingfilé: i korgen" }).click();
  await expect(progress(page)).toHaveText("1 av 3 klara");
  await expect(page.getByText(/Reavarorna ≈ 104 kr/)).toBeVisible();

  // A row in the cart waits under "I korgen", also after a reload.
  await page.reload();
  await expect(progress(page)).toHaveText("1 av 3 klara");
  await inCart(page).click();
  await expect(page.getByRole("button", { name: "Kycklingfilé: tillbaka till listan" })).toBeVisible();
});

test("med en full varukorg syns veckans första dag ovanför högarna när Veckan öppnas, också på en telefon", async ({
  page,
}) => {
  await chooseDemoStore(page);
  for (const index of [0, 1, 2, 3]) {
    await expect(ideas(page).nth(index)).toBeVisible();
    await transitionsDone(page);
    await ideas(page).nth(index).getByRole("link").click();
    await addToBasket(page);
  }
  await openWeek(page);

  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const sheetTop = await planner(page)
    .locator('[data-drop="stacks"]')
    .evaluate((sheet) => sheet.getBoundingClientRect().top);
  const monday = await slot(page, "Måndag lunch").evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(monday.top).toBeGreaterThanOrEqual(0);
  expect(monday.bottom).toBeLessThanOrEqual(sheetTop);
});

test("demoläget räknar veckans kostnad, besparing och pris per matlåda exakt", async ({ page }) => {
  await chooseDemoStore(page);
  await openFirstRecipe(page);
  await page.getByRole("group", { name: "Antal matlådor" }).getByRole("button", { name: "En matlåda till" }).click();
  await addToBasket(page);
  await expect(tab(page, "Handla")).toHaveAccessibleName(/^Handla, \d+ matlådor$/);

  await openWeek(page);
  const summary = page.getByLabel("Veckans kostnad");
  await expect(summary).toContainText("Veckan kostar");
  await expect(summary).toContainText("Per matlåda");
  await expect(summary).not.toContainText("≈");
  // One line, "693 kr · sparar 198 kr · 43 kr/matlåda", so the days start high: the names are for screen readers.
  await expect(summary).toContainText(/\d+ kr\/matlåda$/);
  expect((await summary.boundingBox())!.height).toBeLessThan(40);
  await page.getByRole("button", { name: "Fyll veckan" }).click();
  await expect(placedCount(page)).toHaveText(/^(\d+) av \1 utlagda$/);

  await openShopping(page);
  await page.getByRole("button", { name: /: i korgen$/ }).first().click();
  await expect(progress(page)).toHaveText(/^1 av \d+ klara$/);
  await expect(page.getByText(/^Totalt \d+/)).toBeVisible();

  await page.reload();
  await expect(inCart(page)).toHaveText("I korgen (1)");
  await inCart(page).click();
  await expect(page.getByRole("group").getByRole("button", { name: /: tillbaka till listan$/ })).toBeVisible();
});

test("varukorgen är tom tills man lägger något i den, och man kan tömma den igen", async ({ page }) => {
  await chooseLiveStore(page, [wok]);
  await openWeek(page);
  await expect(page.getByText("Varukorgen är tom.")).toBeVisible();

  await transitionsDone(page);
  await page.getByRole("link", { name: "Välj matlådor" }).click();
  await openFirstRecipe(page);
  await addToBasket(page);
  await openWeek(page);
  await page.getByRole("button", { name: "Ta bort Kycklingwok" }).click();
  await expect(page.getByText("Varukorgen är tom.")).toBeVisible();
});

/** A store with the wok in the basket, on Veckan. */
async function weekWithWok(page: Page) {
  await chooseLiveStore(page, [wok]);
  await openFirstRecipe(page);
  await addToBasket(page);
  await openWeek(page);
}

test("veckan har dagarna under varandra, lunch och middag bredvid, med veckans datum och i dag markerad", async ({
  page,
}) => {
  // Thursday 3 December 2026: the week runs from Monday 30 November to Sunday 6 December.
  await page.clock.setFixedTime(new Date(2026, 11, 3, 12));
  await weekWithWok(page);

  const days = planner(page).getByRole("list").first().getByRole("listitem");
  await expect(days).toHaveCount(7);
  await expect(days.first()).toContainText("Mån30");
  await expect(days.last()).toContainText("Sön6");
  await expect(days.nth(3)).toHaveAttribute("data-today", "");

  const [mondayLunch, mondayDinner, tuesdayLunch] = await Promise.all(
    ["Måndag lunch", "Måndag middag", "Tisdag lunch"].map((label) => middle(slot(page, label))),
  );
  expect(Math.round(mondayDinner.y)).toBe(Math.round(mondayLunch.y));
  expect(mondayDinner.x).toBeGreaterThan(mondayLunch.x);
  expect(tuesdayLunch.y).toBeGreaterThan(mondayLunch.y);
  await expect(slot(page, "Måndag lunch")).toHaveAccessibleName("Måndag lunch, tom");
});

test("en tryckning på högen och en på en ruta lägger matlådan där, och högen räknar ner", async ({ page }) => {
  await weekWithWok(page);

  const hint = planner(page).getByText(/^(Ta en matlåda från högen|.* vald · tryck en tom ruta)/);
  await expect(hint).toHaveText("Ta en matlåda från högen och lägg den på en dag");
  // "Dra" on the first stack, until a lunchbox is on a day.
  await expect(planner(page).getByText("Dra", { exact: true })).toBeVisible();
  // Nothing chosen: an empty slot takes nothing.
  await expect(slot(page, "Måndag lunch")).toHaveAttribute("aria-disabled", "true");

  await stack(page, "Kycklingwok").click();
  await expect(stack(page, "Kycklingwok")).toHaveAttribute("aria-pressed", "true");
  await expect(hint).toHaveText("Kycklingwok vald · tryck en tom ruta");
  await slot(page, "Måndag lunch").click();
  await expect(slot(page, "Måndag lunch")).toHaveAccessibleName("Måndag lunch, Kycklingwok");
  await expect(placedCount(page)).toHaveText("1 av 4 utlagda");
  await expect(stack(page, "Kycklingwok")).toHaveAccessibleName("Kycklingwok 3 kvar");
  // Only a screen reader hears what is left: the card shows it in its edges, not in words.
  await expect(stack(page, "Kycklingwok")).toHaveText("Kycklingwok");
  await expect(planner(page).getByText("Dra", { exact: true })).toHaveCount(0);

  // The stack stays chosen while it has lunchboxes left: a tap a day.
  await slot(page, "Tisdag middag").click();
  await expect(placedCount(page)).toHaveText("2 av 4 utlagda");

  // A second tap on the stack lets go of it.
  await stack(page, "Kycklingwok").click();
  await expect(stack(page, "Kycklingwok")).toHaveAttribute("aria-pressed", "false");
  await expect(hint).toHaveText("Ta en matlåda från högen och lägg den på en dag");
  await expect(slot(page, "Onsdag lunch")).toHaveAttribute("aria-disabled", "true");
});

test("krysset tar matlådan från dagen, och fokus stannar på rutan", async ({ page }) => {
  await weekWithWok(page);
  await stack(page, "Kycklingwok").click();
  await slot(page, "Måndag lunch").click();
  await expect(placedCount(page)).toHaveText("1 av 4 utlagda");

  await planner(page).getByRole("button", { name: "Ta bort Kycklingwok från måndag lunch" }).click();
  await expect(slot(page, "Måndag lunch")).toHaveAccessibleName("Måndag lunch, tom");
  await expect(slot(page, "Måndag lunch")).toBeFocused();
  await expect(placedCount(page)).toHaveText("0 av 4 utlagda");
  await expect(stack(page, "Kycklingwok")).toHaveAccessibleName("Kycklingwok 4 kvar");
});

test("med tangentbordet: Enter väljer högen, Enter på en ruta lägger matlådan där och Escape släpper högen", async ({
  page,
}) => {
  await weekWithWok(page);

  await stack(page, "Kycklingwok").focus();
  await page.keyboard.press("Enter");
  await expect(stack(page, "Kycklingwok")).toHaveAttribute("aria-pressed", "true");
  await slot(page, "Fredag middag").focus();
  await page.keyboard.press("Enter");
  await expect(slot(page, "Fredag middag")).toHaveAccessibleName("Fredag middag, Kycklingwok");
  await page.keyboard.press("Escape");
  await expect(stack(page, "Kycklingwok")).toHaveAttribute("aria-pressed", "false");
});

test("en full ruta tar den nya matlådan, och den gamla går tillbaka till sin hög", async ({ page }) => {
  const soup = { ...wok, id: "r2", title: "Linssoppa", url: "https://example.test/recept/2" };
  await chooseLiveStore(page, [wok, soup]);
  for (const title of ["Kycklingwok", "Linssoppa"]) {
    const card = ideas(page).filter({ hasText: title });
    await expect(card).toBeVisible();
    await transitionsDone(page);
    await card.getByRole("link").click();
    await addToBasket(page);
  }
  await openWeek(page);

  await stack(page, "Kycklingwok").click();
  await slot(page, "Måndag lunch").click();
  await stack(page, "Linssoppa").click();
  await slot(page, "Måndag lunch").click();
  await expect(slot(page, "Måndag lunch")).toHaveAccessibleName("Måndag lunch, Linssoppa");
  await expect(stack(page, "Kycklingwok")).toHaveAccessibleName("Kycklingwok 4 kvar");
  await expect(stack(page, "Linssoppa")).toHaveAccessibleName("Linssoppa 3 kvar");
  await expect(placedCount(page)).toHaveText("1 av 8 utlagda");
});

test("med musen dras en matlåda från högen till en dag, och tillbaka till högarna", async ({ page }) => {
  await weekWithWok(page);

  const monday = slot(page, "Måndag lunch");
  await mouseDrag(page, monday, stack(page, "Kycklingwok"), monday);
  await expect(slot(page, "Måndag lunch")).toHaveAccessibleName("Måndag lunch, Kycklingwok");
  await expect(placedCount(page)).toHaveText("1 av 4 utlagda");
  // A drag is not a tap: the stack isn't chosen after it.
  await expect(stack(page, "Kycklingwok")).toHaveAttribute("aria-pressed", "false");

  await mouseDrag(page, monday, monday, stack(page, "Kycklingwok"));
  await expect(slot(page, "Måndag lunch")).toHaveAccessibleName("Måndag lunch, tom");
  await expect(placedCount(page)).toHaveText("0 av 4 utlagda");
});

test("ett finger som håller högen drar matlådan, men ett finger som rör sig direkt skrollar", async ({ page }) => {
  await weekWithWok(page);

  // Moving at once is a swipe: nothing lifts.
  const tuesday = slot(page, "Tisdag lunch");
  await touchDrag(page, tuesday, stack(page, "Kycklingwok"), tuesday, false);
  await expect(slot(page, "Tisdag lunch")).toHaveAccessibleName("Tisdag lunch, tom");

  await touchDrag(page, tuesday, stack(page, "Kycklingwok"), tuesday);
  await expect(slot(page, "Tisdag lunch")).toHaveAccessibleName("Tisdag lunch, Kycklingwok");
  await expect(placedCount(page)).toHaveText("1 av 4 utlagda");

  // Held on its day, it goes back onto the stacks.
  await touchDrag(page, tuesday, tuesday, stack(page, "Kycklingwok"));
  await expect(slot(page, "Tisdag lunch")).toHaveAccessibleName("Tisdag lunch, tom");
  await expect(placedCount(page)).toHaveText("0 av 4 utlagda");
});

test("ett riktigt finger lyfter matlådan från högen och lägger den på en dag ovanför", async ({ page }, testInfo) => {
  const f = await finger(page, testInfo);
  test.skip(!f.gestures, "Touch gestures run in Chromium only");
  await weekWithWok(page);
  const tuesday = slot(page, "Tisdag lunch");
  await expect(tuesday).toBeInViewport();
  // On its way up the finger crosses the edge above the stacks: the week stays put under it.
  await f.drag(stack(page, "Kycklingwok"), tuesday);
  await expect(slot(page, "Tisdag lunch")).toHaveAccessibleName("Tisdag lunch, Kycklingwok");
  await expect(placedCount(page)).toHaveText("1 av 4 utlagda");
});

test.describe("inköpslistan", () => {
  // The chicken's row wherever it shows: on the list, or in an open section.
  const chicken = (page: Page) => page.getByRole("listitem").filter({ hasText: "Kycklingfilé" });
  // On the list, it has "I korgen"; in a section, "Tillbaka till listan".
  const toCart = (page: Page) => page.getByRole("button", { name: "Kycklingfilé: i korgen" });
  const toHome = (page: Page) => page.getByRole("button", { name: "Kycklingfilé: hemma" });
  const back = (page: Page) => page.getByRole("button", { name: "Kycklingfilé: tillbaka till listan" });
  const snackbar = (page: Page) => page.getByRole("status").filter({ hasText: /(i korgen|hemma|tillbaka till listan)$/ });
  const total = (page: Page) => page.getByText(/^Reavarorna/);
  const undo = (page: Page) => page.getByRole("button", { name: "Ångra" });
  const keyOf = (button: Locator) => button.evaluate((element) => element.closest("li")!.dataset.key);

  test.beforeEach(async ({ page }) => {
    await chooseLiveStore(page, [wok]);
    await openFirstRecipe(page);
    await addToBasket(page);
    await openWeek(page);
    await openShopping(page);
    await expect(progress(page)).toHaveText("0 av 3 klara");
    await transitionsDone(page);
  });

  test("varje rad har stora knappar med namn: Hemma och I korgen, och Tillbaka till listan under I korgen", async ({
    page,
  }) => {
    for (const button of [toHome(page), toCart(page)]) {
      await expect(button).toBeVisible();
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(toHome(page)).toHaveText("Hemma");
    await expect(toCart(page)).toHaveText("I korgen");
    // Under the product, not beside it: a long name never crowds them.
    const text = (await chicken(page).getByText("Kycklingfilé").boundingBox())!;
    expect((await toCart(page).boundingBox())!.y).toBeGreaterThan(text.y + text.height);

    await toCart(page).click();
    await expect(snackbar(page)).toHaveText("Kycklingfilé i korgen");
    await expect(inCart(page)).toHaveText("I korgen (1)");
    await expect(toCart(page)).toHaveCount(0);
    await inCart(page).click();
    await expect(back(page)).toHaveText("Tillbaka till listan");
    expect((await back(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // One row has no "Alla tillbaka": its own button does that.
    await expect(page.getByRole("button", { name: /alla tillbaka till listan$/ })).toHaveCount(0);
  });

  test("ett svep åt höger lägger raden under I korgen, och den stannar där efter en omladdning", async ({ page }) => {
    await swipe(page, chicken(page), 0.7);

    await expect(toCart(page)).toHaveCount(0);
    await expect(progress(page)).toHaveText("1 av 3 klara");
    await expect(snackbar(page)).toHaveText("Kycklingfilé i korgen");
    await expect(undo(page)).toBeVisible();
    await expect(inCart(page)).toHaveText("I korgen (1)");
    // In the cart it still costs what it costs.
    await expect(total(page)).toContainText("≈ 104 kr");

    await page.reload();
    await expect(progress(page)).toHaveText("1 av 3 klara");
    await expect(toCart(page)).toHaveCount(0);
    await inCart(page).click();
    await expect(back(page)).toBeVisible();
  });

  test("ett svep åt vänster lägger raden under Hemma, utanför totalen, och Ångra tar tillbaka den", async ({ page }) => {
    await expect(total(page)).toContainText("≈ 104 kr · du sparar ≈ 40 kr");
    const row = chicken(page);
    await swipe(page, row, -0.25, { pause: 200, release: false });
    // Pulled to the left, the field behind the row says where it goes.
    await expect(row.locator('[data-for="left"]')).toBeVisible();
    await expect(row.locator('[data-for="left"]')).toHaveText("Hemma");
    await expect(row.locator('[data-for="right"]')).toBeHidden();
    await page.mouse.up();
    await expect.poll(() => row.evaluate((element) => element.style.getPropertyValue("--swipe-x"))).toBe("0px");

    await swipe(page, chicken(page), -0.7);
    await expect(toHome(page)).toHaveCount(0);
    await expect(snackbar(page)).toHaveText("Kycklingfilé hemma");
    await expect(atHome(page)).toHaveText("Hemma (1)");
    await expect(inCart(page)).toHaveCount(0);
    await expect(progress(page)).toHaveText("1 av 3 klara");
    // What is at home isn't bought: only the broccoli is left in the total.
    await expect(total(page)).toContainText("≈ 15 kr · du sparar ≈ 10 kr");

    await undo(page).click();
    await expect(toHome(page)).toBeVisible();
    await expect(atHome(page)).toHaveCount(0);
    await expect(total(page)).toContainText("≈ 104 kr");
    await expect(progress(page)).toHaveText("0 av 3 klara");
  });

  test("Hemma från tangentbordet, fokus går till nästa rads Hemma, och ett svep under Hemma tar tillbaka raden", async ({
    page,
  }) => {
    const next = page.getByRole("button", { name: /: hemma$/ }).nth(1);
    const nextKey = await keyOf(next);
    // From the keyboard: Safari doesn't focus a button it clicks.
    await toHome(page).focus();
    await page.keyboard.press("Enter");
    await expect(snackbar(page)).toHaveText("Kycklingfilé hemma");
    await expect(atHome(page)).toHaveText("Hemma (1)");
    // The focus moves on to the same button of the next row, so the keyboard can go on down the list.
    const focused = page.getByRole("button", { name: /: hemma$/ }).first();
    await expect(focused).toBeFocused();
    expect(await keyOf(focused)).toBe(nextKey);

    await atHome(page).click();
    await expect(back(page)).toBeVisible();
    await transitionsDone(page);
    await swipe(page, chicken(page), 0.7);
    await expect(atHome(page)).toHaveCount(0);
    await expect(toHome(page)).toBeVisible();
    await expect(progress(page)).toHaveText("0 av 3 klara");
    await expect(total(page)).toContainText("≈ 104 kr");
  });

  test("ett kort svep fjädrar tillbaka", async ({ page }) => {
    const row = chicken(page);
    await swipe(page, row, 0.2, { pause: 200 });

    await expect.poll(() => row.evaluate((element) => element.style.getPropertyValue("--swipe-x"))).toBe("0px");
    await expect(toCart(page)).toBeVisible();
    await expect(progress(page)).toHaveText("0 av 3 klara");
    await expect(undo(page)).toHaveCount(0);
  });

  test("Ångra tar tillbaka raden till listan", async ({ page }) => {
    await swipe(page, chicken(page), 0.7);
    await expect(inCart(page)).toHaveText("I korgen (1)");

    await undo(page).click();
    await expect(toCart(page)).toBeVisible();
    await expect(progress(page)).toHaveText("0 av 3 klara");
    await expect(inCart(page)).toHaveCount(0);
    await expect(undo(page)).toHaveCount(0);
  });

  for (const [way, share] of [
    ["I korgen", 0.7],
    ["Hemma", -0.7],
  ] as const) {
    const section = (page: Page) => page.getByText(new RegExp(`^${way} \\(1\\)$`));

    test(`efter ett svep till ${way} kommer raden tillbaka hel, med Ångra och från ${way}`, async ({ page }) => {
      await swipe(page, chicken(page), share);
      await expect(section(page)).toBeVisible();
      await transitionsDone(page);
      await undo(page).click();
      await expectRowAtRest(page, chicken(page));

      // Back from its section with a swipe the other way.
      await swipe(page, chicken(page), share);
      await section(page).click();
      await transitionsDone(page);
      await swipe(page, chicken(page), -share);
      await expect(section(page)).toHaveCount(0);
      await expectRowAtRest(page, chicken(page));
    });

    test(`efter knappen ${way} kommer raden tillbaka hel, med Ångra och med Tillbaka till listan`, async ({ page }) => {
      // Ångra from the keyboard focuses the row again, which is what once scrolled it sideways.
      await page.getByRole("button", { name: `Kycklingfilé: ${way.toLowerCase()}` }).click();
      await expect(section(page)).toBeVisible();
      await transitionsDone(page);
      await undo(page).focus();
      await page.keyboard.press("Enter");
      await expectRowAtRest(page, chicken(page));
      await expect(page.getByRole("button", { name: `Kycklingfilé: ${way.toLowerCase()}` })).toBeFocused();

      await page.getByRole("button", { name: `Kycklingfilé: ${way.toLowerCase()}` }).click();
      await section(page).click();
      await back(page).click();
      await expect(section(page)).toHaveCount(0);
      await expect(progress(page)).toHaveText("0 av 3 klara");
      await expectRowAtRest(page, chicken(page));
    });
  }

  test("Alla tillbaka till listan tar hela I korgen tillbaka, och Ångra lägger dem där igen", async ({ page }) => {
    const allBack = page.getByRole("button", { name: "I korgen: alla tillbaka till listan" });
    for (let left = 2; left >= 1; left--) {
      await page.getByRole("button", { name: /: i korgen$/ }).first().click();
      await expect(page.getByRole("button", { name: /: i korgen$/ })).toHaveCount(left);
    }
    await expect(progress(page)).toHaveText("2 av 3 klara");
    const cost = await total(page).textContent();
    await inCart(page).click();
    await expect(allBack).toHaveText("Alla tillbaka till listan");

    // No question first: it is done at once, with an undo.
    await allBack.focus();
    await page.keyboard.press("Enter");
    await expect(snackbar(page)).toHaveText("2 varor tillbaka till listan");
    await expect(inCart(page)).toHaveCount(0);
    await expect(progress(page)).toHaveText("0 av 3 klara");
    await expect(page.getByRole("button", { name: /: i korgen$/ })).toHaveCount(3);
    await expect(total(page)).toHaveText(cost!);
    // The focus moves to the first row it brought back.
    await expect(page.getByRole("button", { name: /: hemma$/ }).first()).toBeFocused();
    for (const row of await page.getByRole("main").getByRole("listitem").all()) await expectRowAtRest(page, row);

    await undo(page).click();
    await expect(inCart(page)).toHaveText("I korgen (2)");
    await expect(progress(page)).toHaveText("2 av 3 klara");
    await expect(page.getByRole("button", { name: /: i korgen$/ })).toHaveCount(1);
    // Open as it was, with the button there again.
    await expect(allBack).toBeVisible();
  });

  test("Alla tillbaka under Hemma gör listan oklar igen, och totalen räknar med raderna", async ({ page }) => {
    for (let left = 3; left >= 1; left--) {
      await page.getByRole("button", { name: /: hemma$/ }).first().click();
      await expect(page.getByRole("button", { name: /: hemma$/ })).toHaveCount(left - 1);
    }
    await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();
    await atHome(page).click();
    await page.getByRole("button", { name: "Hemma: alla tillbaka till listan" }).click();
    await expect(page.getByRole("heading", { name: "Allt klart!" })).toHaveCount(0);
    await expect(progress(page)).toHaveText("0 av 3 klara");
    await expect(total(page)).toContainText("≈ 104 kr");

    await undo(page).click();
    await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();
    await expect(progress(page)).toHaveText("3 av 3 klara");
    await expect(atHome(page)).toHaveText("Hemma (3)");
  });

  test("I korgen döljer raden, och under I korgen tar knappen eller ett svep tillbaka den", async ({ page }) => {
    await toCart(page).click();
    await expect(snackbar(page)).toHaveText("Kycklingfilé i korgen");
    await expect(inCart(page)).toHaveText("I korgen (1)");
    await expect(toCart(page)).toHaveCount(0);

    await inCart(page).click();
    await back(page).click();
    await expect(inCart(page)).toHaveCount(0);
    await expect(toCart(page)).toBeVisible();
    await expect(progress(page)).toHaveText("0 av 3 klara");

    await toCart(page).click();
    await expect(inCart(page)).toHaveText("I korgen (1)");
    await inCart(page).click();
    await expect(back(page)).toBeVisible();
    await transitionsDone(page);
    await swipe(page, chicken(page), -0.7);
    await expect(inCart(page)).toHaveCount(0);
    await expect(toCart(page)).toBeVisible();
    await expect(progress(page)).toHaveText("0 av 3 klara");
  });

  test("tangentbordet lägger i korgen, fokus går vidare till nästa rad och Ctrl+Z ångrar", async ({ page }) => {
    const buttons = page.getByRole("button", { name: /: i korgen$/ });
    const next = await keyOf(buttons.nth(1));
    await buttons.first().focus();
    await page.keyboard.press("Space");
    await expect(progress(page)).toHaveText("1 av 3 klara");
    await expect(buttons).toHaveCount(2);
    await expect(buttons.first()).toBeFocused();
    expect(await keyOf(buttons.first())).toBe(next);

    await page.keyboard.press("Control+z");
    await expect(buttons).toHaveCount(3);
    await expect(progress(page)).toHaveText("0 av 3 klara");
  });

  test("utan rörelser försvinner raden ändå, och Ångra tar tillbaka den", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await toCart(page).click();
    await expect(toCart(page)).toHaveCount(0);
    await undo(page).click();
    await expect(toCart(page)).toBeVisible();
  });

  test("när allt är i korgen eller hemma säger listan det", async ({ page }) => {
    await swipe(page, chicken(page), -0.7);
    await expect(atHome(page)).toHaveText("Hemma (1)");
    const buttons = page.getByRole("button", { name: /: i korgen$/ });
    for (let left = 1; left >= 0; left--) {
      await buttons.first().click();
      await expect(buttons).toHaveCount(left);
    }
    await expect(progress(page)).toHaveText("3 av 3 klara");
    await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Se vad det kostade" })).toBeVisible();
    await expect(inCart(page)).toHaveText("I korgen (2)");
  });

  test("Ångra-rutan täcker aldrig den sista raden", async ({ page }) => {
    await swipe(page, chicken(page), 0.7);
    await expect(undo(page)).toBeVisible();
    await transitionsDone(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

    const bar = (await undo(page).locator("..").boundingBox())!;
    for (const last of [page.getByRole("main").getByRole("listitem").last(), inCart(page)]) {
      await expect(last).toBeInViewport();
      const box = (await last.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    }
  });
});

/**
 * The row sits where it belongs once its animations are done: not moved sideways, its buttons and its whole
 * text inside the card.
 */
async function expectRowAtRest(page: Page, row: Locator) {
  await expect(row).toHaveAttribute("data-phase", "idle");
  await transitionsDone(page);
  const surface = row.locator("> div");
  await expect.poll(() => surface.evaluate((element) => getComputedStyle(element).translate)).toMatch(/^(none|0px)$/);
  const [rowBox, surfaceBox] = await Promise.all([row.boundingBox(), surface.boundingBox()]);
  expect(Math.round(surfaceBox!.x)).toBe(Math.round(rowBox!.x));
  const button = row.getByRole("button").last();
  await expect(button).toBeVisible();
  expect((await button.boundingBox())!.x).toBeGreaterThanOrEqual(rowBox!.x);
  expect((await row.getByRole("paragraph").first().boundingBox())!.x).toBeGreaterThanOrEqual(rowBox!.x);
}

/**
 * Drags the row sideways with the mouse, as a finger would: down, a few moves, up. A positive share swipes
 * right, a negative one left. A pause before letting go drops the velocity, so only the distance counts;
 * `release: false` holds on, to look at the row mid-swipe.
 */
async function swipe(page: Page, row: Locator, share: number, { pause = 0, release = true } = {}) {
  // Clear of the Ångra bar, as a finger would be: the view only leaves room for it once scrolled to the end.
  await row.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await transitionsDone(page);
  // page.mouse skips the actionability checks: wait until the row itself, not a view transition's overlay,
  // takes the pointer.
  await row.hover({ trial: true });
  const box = (await row.boundingBox())!;
  const y = box.y + Math.min(28, box.height / 2);
  const x = share > 0 ? box.x + 40 : box.x + box.width * 0.7;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++) {
    await page.mouse.move(x + (box.width * share * step) / 10, y);
    await page.waitForTimeout(16);
  }
  if (pause) await page.waitForTimeout(pause);
  if (release) await page.mouse.up();
}
