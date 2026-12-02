import { expect, test, type Page } from "@playwright/test";

function cloudPlayStates(page: Page) {
  return page.getByTestId("sky").locator(":scope > div").evaluateAll((clouds) =>
    clouds.map((cloud) => getComputedStyle(cloud).animationPlayState),
  );
}

test("molnen driver över himlen", async ({ page }) => {
  await page.goto("./");

  const states = await cloudPlayStates(page);
  expect(states.length).toBeGreaterThan(0);
  expect(new Set(states)).toEqual(new Set(["running"]));
});

test("molnen står still när användaren vill ha mindre rörelse", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");

  expect(new Set(await cloudPlayStates(page))).toEqual(new Set(["paused"]));
});
