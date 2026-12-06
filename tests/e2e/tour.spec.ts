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

// Enough cards for two rows of them on every screen, so the recipe step has a caption on each.
const MANY = Array.from({ length: 8 }, (_, i) => ({ ...salsa, id: `salsa${i}`, title: `Limesalsa ${i + 1}` }));

// These tests start like a first visit: without the "tour seen" the config seeds for every other test.
test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes: MANY } }));
});

const bubble = (page: Page) => page.getByRole("dialog", { name: "Guide" });
const captions = (page: Page) => page.getByRole("note", { name: "Guide" });
const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");
const progress = (page: Page) => page.getByRole("status").filter({ hasText: /klara$/ });
const firstRow = (page: Page) => page.locator('li[data-side="list"]').first();
const planner = (page: Page) => page.getByRole("region", { name: "Kalender" });
const stack = (page: Page) =>
  planner(page).getByRole("list", { name: "Matlådor att lägga ut" }).getByRole("button", { name: /^Limesalsa 1 / });
const placed = (page: Page) => planner(page).getByRole("status");
const tint = (page: Page) => page.locator("[data-tour-tint]");

/** The bubble shows this step, whole and inside the screen. */
async function expectStep(page: Page, text: string | RegExp) {
  await expect(bubble(page)).toContainText(text);
  await transitionsDone(page);
  await expectOnScreen(page, bubble(page));
}

/**
 * A step that moves on by itself: it shows, with no button to go on, and a few seconds later it is gone without
 * a tap. The mouse goes to the corner first, as pointing at the bubble holds its time.
 */
async function expectTimedStep(page: Page, text: string) {
  await expectStep(page, text);
  await expect(bubble(page).getByRole("button", { name: /^(Nästa|Klar)$/ })).toHaveCount(0);
  await page.mouse.move(0, 0);
  await expect(bubble(page).getByText(text)).toHaveCount(0, { timeout: 10_000 });
}

/**
 * On screen. WebKit's iPhone emulation on Windows draws a 14px scrollbar, so its visible area is 14px narrower
 * than the page and pans sideways when a click lands near the right edge, which shifts every fixed box by 14px
 * (a real iPhone's scrollbar lies over the page). Pan back first, so the box is measured where the page put it.
 */
async function expectOnScreen(page: Page, locator: Locator) {
  await page.evaluate(() => window.scrollTo({ left: 0, top: window.scrollY, behavior: "instant" }));
  const box = await locator.boundingBox();
  const screen = page.viewportSize();
  expect(box && screen).toBeTruthy();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(screen!.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(screen!.height);
}

/** What a tap at the middle of the element hits is the element: no tint, ring or bubble over it. */
async function expectFree(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const free = await locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit !== null && element.contains(hit);
  });
  expect(free).toBe(true);
}

/**
 * An empty slot on screen that a tap reaches: the first one no bubble or bar lies over. The step's bubble sits
 * above the stacks, over some of the days, and the visitor taps any day they see.
 */
async function freeSlot(page: Page): Promise<Locator> {
  const empty = planner(page).getByRole("button", { name: /, tom$/ });
  const index = await empty.evaluateAll((buttons) =>
    buttons.findIndex((button) => {
      const box = button.getBoundingClientRect();
      if (box.height === 0 || box.top < 0 || box.bottom > innerHeight) return false;
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return hit !== null && button.contains(hit);
    }),
  );
  expect(index).toBeGreaterThanOrEqual(0);
  return empty.nth(index);
}

/** The row step's bubble shows both ways at once: Hemma to the left, I korgen to the right. */
async function expectHints(page: Page) {
  const hints = bubble(page).getByRole("listitem");
  await expect(hints).toHaveCount(2);
  await expect(hints.first()).toHaveText("← Hemma: det du redan har");
  await expect(hints.last()).toHaveText("I korgen →: det du lagt i korgen");
  const [left, right] = [(await hints.first().boundingBox())!, (await hints.last().boundingBox())!];
  expect(left.x + left.width).toBeLessThanOrEqual(right.x);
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
  await expect(page.getByRole("dialog", { name: "Limesalsa 1" })).toBeVisible();
}

/** Puts the first recipe in the basket without the tour, as a visitor who skipped it. */
async function addSalsa(page: Page) {
  await openRecipe(page);
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(page.getByRole("dialog", { name: "Limesalsa 1" })).toBeHidden();
}

async function open(page: Page, label: string, heading: string) {
  await transitionsDone(page);
  await tab(page, label).click();
  await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
}

/** Presses a row's button: "Hemma" or "I korgen" on the first row still on the list. */
async function press(page: Page, choice: "hemma" | "i korgen") {
  // Not while a row marked just before is still on its way: the first row on the list would be that one.
  await expect(page.locator("li[data-phase=leaving]")).toHaveCount(0);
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

/** Starts the stored tour at this step, after a reload, as a visitor who has taken it this far. */
async function tourAt(page: Page, step: string) {
  await page.evaluate((id) => localStorage.setItem("matladan:tour:v1", id), step);
  await page.reload();
}

test("turen går från startsidan till Laga med riktiga tryck, alla elva steg", async ({ page }) => {
  // Three steps wait their few seconds, and every row is marked: in WebKit it takes about a minute.
  test.slow();
  await page.goto("./");
  await expectStep(page, "Sök på din butik.");
  // A step that waits for the visitor has no "Nästa": doing it is the way on.
  await expect(bubble(page).getByRole("button", { name: "Nästa" })).toHaveCount(0);
  await chooseStore(page);

  // Mina fynd: pointed at, and on after a few seconds.
  await expectTimedStep(page, "Har du egna fynd? Byt här.");

  // The recipe step: a caption on each of the list's first two rows, no bubble and no tint, any card is right.
  await expect(captions(page)).toHaveCount(2);
  await expect(captions(page).first()).toContainText("Vilken som helst går bra.");
  await expect(captions(page).last()).toContainText("Tryck på den du vill laga.");
  await expect(bubble(page)).toHaveCount(0);
  await expect(tint(page)).toHaveCount(0);
  await openRecipe(page);
  await expect(captions(page)).toHaveCount(0);

  await expectStep(page, "Lägg i varukorgen.");
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();

  // The drawer closes once the lunchboxes are in the basket, and the step points at the tab.
  await expect(page.getByRole("dialog", { name: "Limesalsa 1" })).toBeHidden();
  await expectStep(page, "Tryck här och se veckan.");
  await open(page, "Veckan", "Planera veckan");

  // Veckan's three, a spotlight each.
  await expect(tint(page)).toHaveAttribute("data-tour-tint", "dim");
  await expectTimedStep(page, "Här planerar du veckan, om du vill. Du behöver inte fylla alla dagar.");
  await expectStep(page, "Dra en matlåda till en dag, eller tryck på den och sen på dagen.");
  await expect(tint(page)).toHaveAttribute("data-tour-tint", "dim");
  // The tint takes no taps: a stack, then a day, places a lunchbox, and that moves the tour on.
  await expectFree(stack(page));
  await stack(page).click();
  await (await freeSlot(page)).click();
  await expect(placed(page)).toHaveText("1 av 4 utlagda");
  await expectTimedStep(page, "Tryck Fyll veckan så läggs resten ut.");
  await expectStep(page, "Tryck Handla när du ska handla.");
  await open(page, "Handla", "Handla");

  // Handla: every row, one at a time, counted, with both ways to mark it; no early way out.
  await expectStep(page, "Har du den hemma, eller lägger du den i korgen?");
  await expect(bubble(page)).toContainText("Vara 1 av 4");
  await expectHints(page);
  await expect(tint(page)).toHaveCSS("box-shadow", "none");
  await expectFree(firstRow(page).getByRole("button", { name: /: hemma$/ }));
  await press(page, "hemma");
  await expect(bubble(page)).toContainText("Vara 2 av 4");
  await swipe(page, "right");
  await expect(bubble(page)).toContainText("Vara 3 av 4");
  await press(page, "i korgen");
  await expect(bubble(page)).toContainText("Vara 4 av 4");
  await expect(progress(page)).toHaveText("3 av 4 klara");
  await swipe(page, "left");
  await expect(progress(page)).toHaveText("4 av 4 klara");
  await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();

  await expectStep(page, "Tryck här och se vad veckan kostade.");
  await transitionsDone(page);
  await page.getByRole("link", { name: "Se vad det kostade" }).click();
  await expect(page.getByRole("heading", { name: "Vad det kostade" })).toBeVisible();

  // Klart's rating: its own bubble, and the card's "Hoppa över" moves on (nothing is sent).
  await expectStep(page, "Berätta gärna hur det gick, eller hoppa över.");
  await transitionsDone(page);
  await page.locator('[data-tour="rating"]').getByRole("button", { name: "Hoppa över", exact: true }).click();

  await expectStep(page, "Tryck Laga mat när du ska laga matlådorna.");
  await transitionsDone(page);
  await page.getByRole("link", { name: "Laga mat" }).click();
  await expect(page.getByRole("heading", { name: "Laga", exact: true })).toBeVisible();

  await expectStep(page, "Här hittar du recepten. Ta bort kortet när du är klar.");
  await bubble(page).getByRole("button", { name: "Klar" }).click();
  await expect(bubble(page)).toHaveCount(0);

  // Done for good: not after a reload, and not on any view.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Laga", exact: true })).toBeVisible();
  for (const [label, heading] of [
    ["Matlådor", "Veckans matlådor"],
    ["Veckan", "Planera veckan"],
    ["Handla", "Handla"],
  ]) {
    await open(page, label, heading);
    await transitionsDone(page);
    await expect(bubble(page)).toHaveCount(0);
    await expect(captions(page)).toHaveCount(0);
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
    tint(page).boundingBox(),
    page.getByRole("list", { name: "Sökresultat" }).boundingBox(),
  ]);
  expect(hole!.y).toBeLessThanOrEqual(list!.y);
  expect(hole!.y + hole!.height).toBeGreaterThanOrEqual(list!.y + list!.height);
  expect(hole!.x).toBeLessThanOrEqual(list!.x);
  expect(hole!.x + hole!.width).toBeGreaterThanOrEqual(list!.x + list!.width);

  await result.click();
  await expectStep(page, "Har du egna fynd? Byt här.");
});

test("ett steg som går vidare själv väntar medan man håller i bubblan", async ({ page }, testInfo) => {
  await page.goto("./");
  await chooseStore(page);
  await expectStep(page, "Har du egna fynd? Byt här.");
  // Not pointed at to start with: the mouse rests where the store was picked, which the bubble may cover.
  await page.mouse.move(0, 0);
  // Its button has the focus: longer than its few seconds, it stays.
  const skip = bubble(page).getByRole("button", { name: "Hoppa över guiden" });
  await skip.focus();
  await page.waitForTimeout(6500);
  await expect(bubble(page)).toContainText("Har du egna fynd? Byt här.");
  // Pointed at with a mouse, the same (a finger can't point).
  if (testInfo.project.name === "desktop") {
    await bubble(page).hover();
    await skip.blur();
    await page.waitForTimeout(6500);
    await expect(bubble(page)).toContainText("Har du egna fynd? Byt här.");
    await page.mouse.move(0, 0);
  } else {
    await skip.blur();
  }
  await expect(captions(page).first()).toBeVisible({ timeout: 10_000 });
});

test.describe("under reducerad rörelse", () => {
  test.use({ reducedMotion: "reduce" });

  test("står receptstegets texter hela på sina rader, och Escape där avslutar turen", async ({ page }) => {
    await page.goto("./");
    await chooseStore(page);
    await tourAt(page, "lunchboxes");
    await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();

    // Whole at once: the typed part is the whole sentence from the start.
    await expect(captions(page)).toHaveCount(2);
    for (const [index, text] of ["Vilken som helst går bra.", "Tryck på den du vill laga."].entries()) {
      await expect(captions(page).nth(index).locator("p > span").first()).toHaveText(text);
    }
    // Each over the top of its own row of cards, the second lower down than the first.
    const first = (await captions(page).first().boundingBox())!;
    const second = (await captions(page).last().boundingBox())!;
    const tops = await ideas(page).evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
    const rows = [...new Set(tops.map(Math.round))].sort((a, b) => a - b);
    expect(Math.abs(first.y - rows[0])).toBeLessThan(40);
    expect(Math.abs(second.y - rows[1])).toBeLessThan(40);
    // Nothing scrolled by itself.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await expect(captions(page).first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(captions(page)).toHaveCount(0);
    await page.reload();
    await expect(ideas(page).first()).toBeVisible();
    await transitionsDone(page);
    await expect(captions(page)).toHaveCount(0);
    await expect(bubble(page)).toHaveCount(0);
  });
});

test("Hoppa över stänger turen för gott, och Visa guiden startar den igen", async ({ page }) => {
  await page.goto("./");
  await expectStep(page, "Sök på din butik.");
  await bubble(page).getByRole("button", { name: "Hoppa över guiden" }).click();
  await expect(bubble(page)).toHaveCount(0);

  await page.reload();
  await chooseStore(page);
  await expect(bubble(page)).toHaveCount(0);
  await expect(captions(page)).toHaveCount(0);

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

test("Handla och Laga visar ingen egen introduktion när turen hoppats över", async ({ page }) => {
  await page.goto("./");
  await bubble(page).getByRole("button", { name: "Hoppa över guiden" }).click();
  await chooseStore(page);
  await addSalsa(page);
  for (const [label, heading] of [
    ["Veckan", "Planera veckan"],
    ["Handla", "Handla"],
    ["Laga", "Laga"],
  ]) {
    await open(page, label, heading);
    await transitionsDone(page);
    await expect(bubble(page)).toHaveCount(0);
  }
});

test("bubblan ligger ovanför receptlådan, och Escape där stänger bara turen", async ({ page }) => {
  await page.goto("./");
  await chooseStore(page);
  await tourAt(page, "lunchboxes");
  await expect(captions(page).first()).toBeVisible();
  await openRecipe(page);
  await expectStep(page, "Lägg i varukorgen.");

  // In the top layer above the modal drawer: the bubble is what is under its own middle, and it takes taps.
  await expectFree(bubble(page));

  // Escape in the bubble skips the tour and leaves the drawer open.
  await bubble(page).focus();
  await page.keyboard.press("Escape");
  await expect(bubble(page)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Limesalsa 1" })).toBeVisible();
});

test("Fyll veckan hoppas över när alla matlådor redan ligger på en dag", async ({ page }) => {
  await page.goto("./");
  await bubble(page).getByRole("button", { name: "Hoppa över guiden" }).click();
  await chooseStore(page);
  // One lunchbox in the basket: placing it leaves nothing for "Fyll veckan".
  await openRecipe(page);
  const stepper = page.getByRole("group", { name: "Antal matlådor" });
  const fewer = stepper.getByRole("button", { name: "En matlåda färre" });
  while (await fewer.isEnabled()) await fewer.click();
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(page.getByRole("dialog", { name: "Limesalsa 1" })).toBeHidden();
  await tourAt(page, "place");
  await open(page, "Veckan", "Planera veckan");

  await expectStep(page, "Dra en matlåda till en dag, eller tryck på den och sen på dagen.");
  await stack(page).click();
  await (await freeSlot(page)).click();
  await expect(placed(page)).toHaveText("1 av 1 utlagda");
  await expect(planner(page).getByRole("button", { name: "Fyll veckan" })).toHaveCount(0);
  await expectStep(page, "Tryck Handla när du ska handla.");
});

test("en tur från ett äldre steg på Handla fortsätter med att guida genom varorna", async ({ page }) => {
  await page.goto("./");
  await bubble(page).getByRole("button", { name: "Hoppa över guiden" }).click();
  await chooseStore(page);
  await addSalsa(page);
  // "multibuy" was one of Handla's steps before: the tour goes on from the step that took it over.
  await tourAt(page, "multibuy");
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await open(page, "Handla", "Handla");

  await expectStep(page, "Har du den hemma, eller lägger du den i korgen?");
  for (let row = 1; row <= 4; row++) {
    await expect(bubble(page)).toContainText(`Vara ${row} av 4`);
    await press(page, "i korgen");
  }
  await expect(progress(page)).toHaveText("4 av 4 klara");
  await expectStep(page, "Tryck här och se vad veckan kostade.");
});
