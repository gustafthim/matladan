import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { finger, type Finger } from "./finger";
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

/**
 * The bubble shows this step, whole and inside the screen, with its way on: "Nästa", or "Klar" on the last. Each
 * step's screen is kept as `steps/NN.png` in the test's output folder, to look at on a phone's size.
 */
async function expectStep(page: Page, text: string | RegExp) {
  await expect(bubble(page)).toContainText(text);
  await transitionsDone(page);
  await expectOnScreen(page, bubble(page));
  await expect(bubble(page).getByRole("button", { name: /^(Nästa|Klar)$/ })).toHaveCount(1);
  await keepScreen(page);
}

async function keepScreen(page: Page) {
  const info = test.info();
  const number = String(info.attachments.length + 1).padStart(2, "0");
  const path = info.outputPath("steps", `${number}.png`);
  await page.screenshot({ path });
  await info.attach(number, { path, contentType: "image/png" });
}

/**
 * The guide does nothing by itself: the step stays, and the page doesn't scroll, while the visitor reads. Nor does
 * it make the page wider than the screen, which a finger would then pan sideways.
 */
async function expectStill(page: Page, text: string) {
  const before = await page.evaluate(() => window.scrollY);
  await page.waitForTimeout(2000);
  await expect(bubble(page)).toContainText(text);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await expectNoSidewaysPan(page);
}

async function expectNoSidewaysPan(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return { scrollWidth, clientWidth };
  });
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

/** A step with nothing to do but read: it waits for "Nästa", and goes on with it. */
async function expectReadStep(page: Page, f: Finger, text: string) {
  await expectStep(page, text);
  await expectStill(page, text);
  await f.tap(bubble(page).getByRole("button", { name: "Nästa" }));
  await expect(bubble(page).getByText(text)).toHaveCount(0);
}

/** The guide is out of sight while a lunchbox is on its way to a day: no bubble, ring or tint. */
async function expectGuideAside(page: Page) {
  await expect(bubble(page)).toBeHidden();
  await expect(page.locator("[data-tour-ring]")).toBeHidden();
  await expect(tint(page)).toBeHidden();
}

/** The recipe step's caption lies inside the top of the first card, 8px in, and leaves the dish's name whole. */
async function expectOverFirstCard(page: Page) {
  const [note, card] = [(await captions(page).boundingBox())!, (await ideas(page).first().boundingBox())!];
  const name = (await ideas(page).first().locator("p").first().boundingBox())!;
  expect(Math.abs(note.x - (card.x + 8))).toBeLessThan(2);
  expect(Math.abs(note.width - (card.width - 16))).toBeLessThan(2);
  expect(Math.abs(note.y - (card.y + 8))).toBeLessThan(2);
  expect(note.y + note.height).toBeLessThanOrEqual(name.y);
}

/** The ring lies around the element, a few pixels out, wherever the page has moved. */
async function expectRingOn(page: Page, target: Locator) {
  const ring = page.locator("[data-tour-ring]");
  await expect(async () => {
    const [around, box] = [(await ring.boundingBox())!, (await target.boundingBox())!];
    expect(Math.abs(around.x + 6 - box.x)).toBeLessThan(2);
    expect(Math.abs(around.y + 6 - box.y)).toBeLessThan(2);
    expect(Math.abs(around.width - 12 - box.width)).toBeLessThan(2);
  }).toPass({ timeout: 2000 });
}

/** The bubble lies over none of the element. */
async function expectUncovered(page: Page, target: Locator) {
  const [over, box] = [(await bubble(page).boundingBox())!, (await target.boundingBox())!];
  const apart =
    over.y + over.height <= box.y || box.y + box.height <= over.y || over.x + over.width <= box.x || box.x + box.width <= over.x;
  expect(apart).toBe(true);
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
 * above the stacks, over the days behind it, and on a short phone over all of them: the visitor scrolls the week
 * up, a little at a time, until a day shows above it (the guide never scrolls for them).
 */
async function freeSlot(page: Page, { pastGuide = false } = {}): Promise<Locator> {
  const empty = planner(page).getByRole("button", { name: /, tom$/ });
  let index = -1;
  for (let scrolls = 0; scrolls < 8 && index < 0; scrolls++) {
    if (scrolls > 0) await page.evaluate(() => window.scrollBy({ top: 120, behavior: "instant" }));
    index = await empty.evaluateAll(
      (buttons, pastGuide) =>
        buttons.findIndex((button) => {
          const box = button.getBoundingClientRect();
          if (box.height === 0 || box.top < 0 || box.bottom > innerHeight) return false;
          const hits = document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          const hit = pastGuide ? hits.find((element) => !element.closest("[data-tour-bubble]")) : hits[0];
          return hit !== undefined && button.contains(hit);
        }),
      pastGuide,
    );
  }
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
async function press(page: Page, f: Finger, choice: "hemma" | "i korgen") {
  // Not while a row marked just before is still on its way: the first row on the list would be that one.
  await expect(page.locator("li[data-phase=leaving]")).toHaveCount(0);
  await transitionsDone(page);
  await f.tap(firstRow(page).getByRole("button", { name: new RegExp(`: ${choice}$`) }));
}

/** Swipes the first row on the list sideways, right to the cart, left home: by finger, or else with the mouse. */
async function swipe(page: Page, f: Finger, way: "right" | "left") {
  // Not while a row marked just before is still on its way: the rows under it move up when it is gone.
  await expect(page.locator("li[data-phase=leaving]")).toHaveCount(0);
  const row = firstRow(page);
  await row.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await transitionsDone(page);
  if (f.gestures) {
    await f.swipe(row, way);
    return expectNoSidewaysPan(page);
  }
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

test("turen går från startsidan till Laga med riktiga tryck, alla elva steg", async ({ page }, testInfo) => {
  // Every row is marked and every step read: in WebKit it takes about a minute.
  test.slow();
  const f = await finger(page, testInfo);
  await page.goto("./");
  await expectStep(page, "Sök på din butik.");
  const search = page.getByLabel("Sök på butik, ort eller postnummer");
  await expectRingOn(page, page.locator('[data-tour="store-search"]'));
  await expectStill(page, "Sök på din butik.");

  // Typed with the finger's keyboard: the results open under the field, the ring stays on it, the bubble off them.
  const result = page.getByRole("button", { name: /Willys Exempelcentrum/ });
  await expect(async () => {
    await f.tap(search);
    await search.fill("");
    await page.keyboard.type("willys");
    await expect(result).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expectRingOn(page, page.locator('[data-tour="store-search"]'));
  await expectUncovered(page, page.getByRole("list", { name: "Sökresultat" }));
  await f.tap(result);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await expect(ideas(page).first()).toBeVisible();
  await transitionsDone(page);

  // Mina fynd: pointed at, and on with Nästa.
  await expectRingOn(page, page.locator('[data-tour="own"]'));
  await expectReadStep(page, f, "Har du egna fynd? Byt här.");

  // The recipe step: one caption over the first card, no bubble and no tint, any card is right.
  await expect(captions(page)).toHaveCount(1);
  await expect(captions(page)).toContainText("Tryck på en av maträtterna du vill laga!");
  await expect(captions(page).getByRole("button", { name: "Nästa" })).toBeVisible();
  await expectOverFirstCard(page);
  await keepScreen(page);
  await expect(bubble(page)).toHaveCount(0);
  await expect(tint(page)).toHaveCount(0);
  const before = await page.evaluate(() => window.scrollY);
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await transitionsDone(page);
  await f.tap(ideas(page).first().getByRole("link"));
  await expect(page.getByRole("dialog", { name: "Limesalsa 1" })).toBeVisible();
  await expect(captions(page)).toHaveCount(0);

  await expectStep(page, "Lägg i varukorgen.");
  await f.tap(page.getByRole("button", { name: "Lägg i varukorgen" }));

  // The drawer closes once the lunchboxes are in the basket, and the step points at the tab.
  await expect(page.getByRole("dialog", { name: "Limesalsa 1" })).toBeHidden();
  await expectStep(page, "Tryck här och se veckan.");
  await transitionsDone(page);
  await f.tap(tab(page, "Veckan"));
  await expect(page.getByRole("heading", { name: "Planera veckan", exact: true })).toBeVisible();

  // Veckan's three, a spotlight each.
  await expect(tint(page)).toHaveAttribute("data-tour-tint", "dim");
  await expectReadStep(page, f, "Här planerar du veckan, om du vill. Du behöver inte fylla alla dagar.");
  await expectStep(page, "Dra en matlåda till en dag, eller tryck på den och sen på dagen.");
  await expectStill(page, "Dra en matlåda");
  await expect(tint(page)).toHaveAttribute("data-tour-tint", "dim");
  // The tint takes no taps: a lunchbox held and dragged onto a day, or a stack and then a day, moves the tour on.
  await expectFree(stack(page));
  // Once a lunchbox is on its way, the guide steps aside, so a day behind the bubble is in sight and free.
  if (f.gestures) {
    await f.drag(stack(page), await freeSlot(page, { pastGuide: true }));
  } else {
    await f.tap(stack(page));
    await expectGuideAside(page);
    await f.tap(await freeSlot(page));
  }
  await expect(placed(page)).toHaveText("1 av 4 utlagda");
  await expectReadStep(page, f, "Tryck Fyll veckan så läggs resten ut.");
  await expectStep(page, "Tryck Handla när du ska handla.");
  await transitionsDone(page);
  await f.tap(tab(page, "Handla"));
  await expect(page.getByRole("heading", { name: "Handla", exact: true })).toBeVisible();

  // Handla: every row, one at a time, counted, with both ways to mark it.
  await expectStep(page, "Har du den hemma, eller lägger du den i korgen?");
  await expect(bubble(page)).toContainText("Vara 1 av 4");
  await expectHints(page);
  await expect(tint(page)).not.toHaveCSS("box-shadow", "none");
  await expectFree(firstRow(page).getByRole("button", { name: /: hemma$/ }));
  await press(page, f, "hemma");
  await expect(bubble(page)).toContainText("Vara 2 av 4");
  await swipe(page, f, "right");
  await expect(bubble(page)).toContainText("Vara 3 av 4");
  await press(page, f, "i korgen");
  await expect(bubble(page)).toContainText("Vara 4 av 4");
  await expect(progress(page)).toHaveText("3 av 4 klara");
  await swipe(page, f, "left");
  await expect(progress(page)).toHaveText("4 av 4 klara");
  await expect(page.getByRole("heading", { name: "Allt klart!" })).toBeVisible();

  await expectStep(page, "Tryck här och se vad veckan kostade.");
  await transitionsDone(page);
  await f.tap(page.getByRole("link", { name: "Se vad det kostade" }));
  await expect(page.getByRole("heading", { name: "Vad det kostade" })).toBeVisible();

  // Klart's rating: its own bubble, and the card's "Hoppa över" moves on (nothing is sent).
  await expectStep(page, "Berätta gärna hur det gick, eller hoppa över.");
  await transitionsDone(page);
  await f.tap(page.locator('[data-tour="rating"]').getByRole("button", { name: "Hoppa över", exact: true }));

  await expectStep(page, "Tryck Laga mat när du ska laga matlådorna.");
  await transitionsDone(page);
  await f.tap(page.getByRole("link", { name: "Laga mat" }));
  await expect(page.getByRole("heading", { name: "Laga", exact: true })).toBeVisible();

  await expectStep(page, "Här hittar du recepten. Ta bort kortet när du är klar.");
  await f.tap(bubble(page).getByRole("button", { name: "Klar" }));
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

test("varje steg går vidare med Nästa, också de man kan göra något i", async ({ page }) => {
  await page.goto("./");
  await chooseStore(page);
  await expectStep(page, "Har du egna fynd? Byt här.");
  await bubble(page).getByRole("button", { name: "Nästa" }).click();
  await captions(page).first().getByRole("button", { name: "Nästa" }).click();
  await expect(captions(page)).toHaveCount(0);
  // "Lägg i varukorgen" is in the drawer: it shows once a recipe is open, and Nästa goes on from there too.
  await openRecipe(page);
  await expectStep(page, "Lägg i varukorgen.");
  await bubble(page).getByRole("button", { name: "Nästa" }).click();
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  // A step that asks for a view: Nästa opens it.
  await expectStep(page, "Tryck här och se veckan.");
  await transitionsDone(page);
  await bubble(page).getByRole("button", { name: "Nästa" }).click();
  await expect(page.getByRole("heading", { name: "Planera veckan", exact: true })).toBeVisible();
  for (const text of [
    "Här planerar du veckan",
    "Dra en matlåda till en dag",
    "Tryck Fyll veckan så läggs resten ut.",
  ]) {
    await expectStep(page, text);
    await bubble(page).getByRole("button", { name: "Nästa" }).click();
  }
  await expectStep(page, "Tryck Handla när du ska handla.");
  await expect(placed(page)).toHaveText("0 av 4 utlagda");
  await transitionsDone(page);
  await bubble(page).getByRole("button", { name: "Nästa" }).click();
  await expect(page.getByRole("heading", { name: "Handla", exact: true })).toBeVisible();
  await expectStep(page, "Har du den hemma, eller lägger du den i korgen?");
  // The rest of the list is tinted, and the ring round the first row leaves its category's label whole.
  await expect(tint(page)).toBeVisible();
  const label = (await page.locator('h2[id$="-0"]').boundingBox())!;
  await expect(async () => {
    const ring = (await page.locator("[data-tour-ring]").boundingBox())!;
    expect(ring.y).toBeGreaterThanOrEqual(label.y + label.height - 0.5);
  }).toPass();
  // The list's last step: Nästa goes on to what the week cost, also with rows left to mark.
  await bubble(page).getByRole("button", { name: "Nästa" }).click();
  await expect(page.getByRole("heading", { name: "Vad det kostade", exact: true })).toBeVisible();
  await expectStep(page, "Berätta gärna hur det gick, eller hoppa över.");
});

test("bubblan väntar vid skärmens kant när det den pekar på är utom synhåll", async ({ page }) => {
  await page.goto("./");
  await chooseStore(page);
  await expectStep(page, "Har du egna fynd? Byt här.");
  // The visitor scrolls the control out of sight: the bubble stays at the top, pointing up to it.
  await page.evaluate(() => window.scrollBy({ top: 900, behavior: "instant" }));
  await expect(page.locator('[data-tour="own"]')).not.toBeInViewport();
  await expect(bubble(page)).toHaveAttribute("data-side", "below");
  await expectOnScreen(page, bubble(page));
  // Under the search bar, stuck at the top once the page has scrolled.
  expect((await bubble(page).boundingBox())!.y).toBeLessThan(140);
  // Scrolled back, it is beside the control again.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expectRingOn(page, page.locator('[data-tour="own"]'));
  await expectUncovered(page, page.locator('[data-tour="own"]'));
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

test("ett steg att läsa står kvar tills man trycker Nästa, längre än en undo-ruta", async ({ page }) => {
  await page.goto("./");
  await chooseStore(page);
  await expectStep(page, "Har du egna fynd? Byt här.");
  await page.waitForTimeout(6500);
  await expectStill(page, "Har du egna fynd? Byt här.");
  await expect(captions(page)).toHaveCount(0);
  await bubble(page).getByRole("button", { name: "Nästa" }).click();
  await expect(captions(page).first()).toBeVisible();
});

test.describe("under reducerad rörelse", () => {
  test.use({ reducedMotion: "reduce" });

  test("står receptstegets text hel över första kortet, och Escape där avslutar turen", async ({ page }) => {
    await page.goto("./");
    await chooseStore(page);
    await tourAt(page, "lunchboxes");
    await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();

    // Whole at once: the typed part is the whole sentence from the start.
    await expect(captions(page)).toHaveCount(1);
    await expect(captions(page).locator("p > span").first()).toHaveText("Tryck på en av maträtterna du vill laga!");
    await expectOverFirstCard(page);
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
  // Chosen and let go again: the guide steps aside, and comes back.
  await stack(page).click();
  await expectGuideAside(page);
  await stack(page).click();
  await expect(bubble(page)).toBeVisible();
  await stack(page).click();
  await (await freeSlot(page)).click();
  await expect(placed(page)).toHaveText("1 av 1 utlagda");
  await expect(planner(page).getByRole("button", { name: "Fyll veckan" })).toHaveCount(0);
  await expectStep(page, "Tryck Handla när du ska handla.");
});

test("en tur från ett äldre steg på Handla fortsätter med att guida genom varorna", async ({ page }, testInfo) => {
  const f = await finger(page, testInfo);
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
    await press(page, f, "i korgen");
  }
  await expect(progress(page)).toHaveText("4 av 4 klara");
  await expectStep(page, "Tryck här och se vad veckan kostade.");
});
