import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { pickStore, tab, transitionsDone } from "./helpers";

// Feedback on a tap: every control sinks under the finger, and what a tap changes moves a little (globals.css,
// "A press answers at once", and src/lib/motion/feedback.ts). Runs against the mocked API, as tabs.spec.ts does.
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
  matchedIngredients: ["kycklingfilé"],
  missingIngredients: [],
  ingredients: [{ text: "400 g kycklingfilé", group: null, note: null, optional: false, onSale: ["kycklingfilé"] }],
  steps: [
    { text: "Skär kycklingen i bitar.", group: null },
    { text: "Woka allt i fem minuter.", group: null },
  ],
  notes: [],
};

const ideas = (page: Page) => page.getByRole("list", { name: "Matlådeidéer" }).getByRole("listitem");

/** Records the text of every element the page animates from script (bump and pop), in order. */
async function recordAnimations(page: Page) {
  await page.addInitScript(() => {
    const animated: string[] = [];
    (window as unknown as { animated: string[] }).animated = animated;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
      animated.push((this.textContent ?? "").trim());
      return animate.apply(this, args);
    };
  });
}

const animated = (page: Page) => page.evaluate(() => (window as unknown as { animated: string[] }).animated);

async function chooseStore(page: Page) {
  await page.route(RECIPES, (route: Route) => route.fulfill({ json: { recipes: [wok] } }));
  await page.goto("./");
  await pickStore(page, "willys", /Willys Exempelcentrum/);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await expect(ideas(page).first()).toBeVisible();
  await transitionsDone(page);
}

/**
 * Holds the pointer down on a control until its computed style says `expected`. Polled, not read once after a
 * fixed wait: on a slow runner the press can take longer than --press-time to show. The page settles first, so
 * the pointer goes down where the control ends up, not where it was mid-entrance.
 */
async function expectWhileHeld(
  page: Page,
  control: Locator,
  read: (element: Element) => string,
  expected: string,
): Promise<void> {
  await expect(control).toBeVisible();
  await transitionsDone(page);
  const box = (await control.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  try {
    await expect.poll(() => control.evaluate(read)).toBe(expected);
  } finally {
    await page.mouse.up();
  }
}

test("en knapp som inte hade någon tryckkänsla sjunker nu under fingret, och kommer tillbaka", async ({ page }) => {
  await page.goto("./");
  const guide = page.getByRole("button", { name: "Visa guiden" });

  await expectWhileHeld(page, guide, (element) => getComputedStyle(element).scale, "0.96");
  await expect.poll(() => guide.evaluate((element) => getComputedStyle(element).scale)).toMatch(/^(none|1)$/);
});

test("vid minskad rörelse rör sig inget: knappen mörknar en aning i stället", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  const guide = page.getByRole("button", { name: "Visa guiden" });

  await expectWhileHeld(
    page,
    guide,
    (element) => {
      const style = getComputedStyle(element);
      return `${style.scale} ${style.filter}`;
    },
    "none brightness(0.94)",
  );
});

test("antalet lyfter när det ändras, och en bock växer in när ett steg är klart", async ({ page }) => {
  await recordAnimations(page);
  await chooseStore(page);
  await ideas(page).first().getByRole("link").click();
  const drawer = page.getByRole("dialog", { name: "Kycklingwok" });
  const stepper = drawer.getByRole("group", { name: "Antal matlådor" });
  await expect(stepper).toBeVisible();
  // Shown, not changed: it stays still.
  expect(await animated(page)).not.toContain("4 matlådor");

  await stepper.getByRole("button", { name: "En matlåda till" }).click();
  await expect(stepper).toContainText("5 matlådor");
  expect(await animated(page)).toContain("5 matlådor");

  await drawer.getByRole("button", { name: "Lägg i varukorgen" }).click();
  await expect(drawer).toBeHidden();
  // The count on Handla, which was not there before.
  await expect(tab(page, "Handla")).toHaveAccessibleName("Handla, 5 matlådor");

  await transitionsDone(page);
  await tab(page, "Laga").click();
  await expect(page.getByRole("heading", { name: "Laga", exact: true })).toBeVisible();
  await transitionsDone(page);
  await page.getByRole("list", { name: "Recept att laga" }).getByRole("link", { name: "Kycklingwok" }).click();
  const cooking = page.getByRole("dialog", { name: "Kycklingwok" });
  await cooking.getByText("Skär kycklingen i bitar.").click();
  await expect(cooking.getByRole("checkbox", { name: /^Steg 1/ })).toBeChecked();
  // The number that turns into a check, as it does.
  expect(await animated(page)).toContain("1");

  // Taking it back off is no news: no check grows in.
  const before = (await animated(page)).length;
  await cooking.getByText("Skär kycklingen i bitar.").click();
  await expect(cooking.getByRole("checkbox", { name: /^Steg 1/ })).not.toBeChecked();
  expect((await animated(page)).length).toBe(before);
});

test("vid minskad rörelse lyfter inget antal", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordAnimations(page);
  await chooseStore(page);
  await ideas(page).first().getByRole("link").click();
  const stepper = page.getByRole("dialog").getByRole("group", { name: "Antal matlådor" });
  await stepper.getByRole("button", { name: "En matlåda till" }).click();
  await expect(stepper).toContainText("5 matlådor");
  expect(await animated(page)).not.toContain("5 matlådor");
});

// "Välj" covers the whole card with its link, so a press anywhere on the card sinks its face, never the link: a
// transform on the link would shrink the overlay to it mid-tap, and a tap on the icon would miss.
test("ett tryck var som helst på kortet trycker ner Välj, och öppnar receptet", async ({ page }) => {
  await chooseStore(page);
  const card = ideas(page).first();
  const choose = card.getByRole("link", { name: "Välj Kycklingwok", exact: true });
  const face = choose.getByText("Välj", { exact: true });
  const box = (await card.boundingBox())!;
  // On the icon, far above the button.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.3);
  await page.mouse.down();
  try {
    await expect.poll(() => face.evaluate((element) => getComputedStyle(element).scale)).toBe("0.96");
    expect(await choose.evaluate((element) => getComputedStyle(element).scale)).toBe("none");
  } finally {
    await page.mouse.up();
  }
  await expect(page.getByRole("dialog")).toHaveAccessibleName("Kycklingwok");
});

test("vid minskad rörelse mörknar Välj i stället för att sjunka", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await chooseStore(page);
  const choose = ideas(page).first().getByRole("link", { name: "Välj Kycklingwok", exact: true });
  const face = choose.getByText("Välj", { exact: true });
  await expect(face).toBeVisible();
  // On a phone the first card's "Välj" can sit under the tab bar, where the press would land on the bar instead.
  await face.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const box = (await face.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  try {
    await expect
      .poll(() => face.evaluate((element) => `${getComputedStyle(element).scale} ${getComputedStyle(element).filter}`))
      .toBe("none brightness(0.94)");
  } finally {
    await page.mouse.up();
  }
});
