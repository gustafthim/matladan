import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { tab, transitionsDone } from "./helpers";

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

async function chooseLiveStore(page: Page, recipes: unknown[]) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes } }));
  await page.goto("./");
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
}

async function chooseDemoStore(page: Page) {
  await page.goto("./");
  await page.getByRole("switch", { name: "Demo" }).click();
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("uppsala");
  await page.getByRole("button", { name: /Uppsala Centrum/ }).click();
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
async function closeRecipe(page: Page) {
  await transitionsDone(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function openWeek(page: Page) {
  await transitionsDone(page);
  await tab(page, "Veckan").click();
  await expect(page.getByRole("heading", { name: "Veckan", exact: true })).toBeVisible();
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

  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(page.getByRole("button", { name: /I varukorgen/ })).toBeDisabled();
  await closeRecipe(page);
  await expect(tab(page, "Veckan")).toHaveAccessibleName("Veckan, 14 matlådor");

  await openWeek(page);
  // Only the offers have a price with real data: the totals are theirs, and marked as an estimate.
  const summary = page.getByLabel("Veckans kostnad");
  await expect(summary).toContainText("Reavarorna kostar");
  await expect(summary).toContainText("≈ 104 kr");
  await expect(summary).toContainText("Du sparar");
  await expect(summary).toContainText("≈ 40 kr");
  await expect(summary).not.toContainText("Per matlåda");

  const calendar = page.getByRole("region", { name: "Kalender" });
  await expect(calendar.getByRole("status")).toHaveText("0 av 14 utlagda");
  await calendar.getByLabel("Måndag lunch").selectOption({ index: 1 });
  await expect(calendar.getByRole("status")).toHaveText("1 av 14 utlagda");
  await calendar.getByRole("button", { name: "Fyll veckan" }).click();
  await expect(calendar.getByRole("status")).toHaveText("14 av 14 utlagda");
  await expect(calendar.getByRole("button", { name: "Fyll veckan" })).toHaveCount(0);
  await expect(calendar.getByLabel("Söndag middag")).toHaveValue("r1");
  // A slot shows the lunchbox it eats, like an event in a calendar.
  await expect(calendar.getByLabel("Söndag middag").locator("..")).toContainText("Kycklingwok");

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

test("demoläget räknar veckans kostnad, besparing och pris per matlåda exakt", async ({ page }) => {
  await chooseDemoStore(page);
  await openFirstRecipe(page);
  await page.getByRole("group", { name: "Antal matlådor" }).getByRole("button", { name: "En matlåda till" }).click();
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await closeRecipe(page);
  await expect(tab(page, "Veckan")).toHaveAccessibleName(/^Veckan, \d+ matlådor$/);

  await openWeek(page);
  const summary = page.getByLabel("Veckans kostnad");
  await expect(summary).toContainText("Veckan kostar");
  await expect(summary).toContainText("Per matlåda");
  await expect(summary).not.toContainText("≈");
  await page.getByRole("button", { name: "Fyll veckan" }).click();
  await expect(page.getByRole("region", { name: "Kalender" }).getByRole("status")).toHaveText(/^(\d+) av \1 utlagda$/);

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
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await closeRecipe(page);
  await openWeek(page);
  await page.getByRole("button", { name: "Ta bort Kycklingwok" }).click();
  await expect(page.getByText("Varukorgen är tom.")).toBeVisible();
});

test("kalendern har veckodagarna bredvid varandra, med veckans datum, och öppnar på i dag", async ({ page }) => {
  // Thursday 3 December 2026: the week runs from Monday 30 November to Sunday 6 December.
  await page.clock.setFixedTime(new Date(2026, 11, 3, 12));
  await chooseLiveStore(page, [wok]);
  await openFirstRecipe(page);
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await closeRecipe(page);
  await openWeek(page);

  const calendar = page.getByRole("region", { name: "Kalender" });
  const days = calendar.getByRole("list").getByRole("listitem");
  await expect(days).toHaveCount(7);
  await expect(days.first()).toContainText("Mån30");
  await expect(days.last()).toContainText("Sön6");

  // Side by side: Monday to Sunday along one row, lunch above dinner in each.
  const box = async (label: string) => (await calendar.getByLabel(label).boundingBox())!;
  const [monday, tuesday, sunday, mondayDinner] = await Promise.all(
    ["Måndag lunch", "Tisdag lunch", "Söndag lunch", "Måndag middag"].map(box),
  );
  expect(Math.round(tuesday.y)).toBe(Math.round(monday.y));
  expect(tuesday.x).toBeGreaterThan(monday.x);
  expect(sunday.x).toBeGreaterThan(tuesday.x);
  expect(mondayDinner.y).toBeGreaterThan(monday.y);

  // Today is marked, and in view where the week scrolls sideways.
  await expect(days.nth(3)).toHaveAttribute("data-today", "");
  await expect(calendar.getByLabel("Torsdag lunch")).toBeInViewport();
});

test("kalenderns väljare visar matlådorna i appens lista, inom skärmen, och går att använda med tangentbordet", async ({
  page,
}) => {
  await chooseLiveStore(page, [wok]);
  await openFirstRecipe(page);
  await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await closeRecipe(page);
  await openWeek(page);
  const calendar = page.getByRole("region", { name: "Kalender" });

  // A tap opens the list (Picker.module.css): each lunchbox with how many are left, inside the screen.
  const monday = calendar.getByLabel("Måndag lunch");
  await monday.click();
  const wokChoice = monday.getByRole("option", { name: /Kycklingwok/ });
  await expect(wokChoice).toBeVisible();
  await expect(wokChoice).toContainText("4 kvar");
  const box = (await wokChoice.boundingBox())!;
  const screen = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(screen.width);
  expect(box.y + box.height).toBeLessThanOrEqual(screen.height);
  await wokChoice.click();
  await expect(monday).toHaveValue("r1");
  await expect(calendar.getByRole("status")).toHaveText("1 av 4 utlagda");

  // The keyboard alone: Space opens it, the arrows move, Enter picks.
  const tuesday = calendar.getByLabel("Tisdag lunch");
  await tuesday.focus();
  await page.keyboard.press("Space");
  await expect(tuesday.getByRole("option", { name: /Kycklingwok/ })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(tuesday).toHaveValue("r1");
  await expect(calendar.getByRole("status")).toHaveText("2 av 4 utlagda");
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
    await page.getByRole("button", { name: "Lägg i varukorgen" }).click();
    await closeRecipe(page);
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
