import { expect, test, type Page } from "@playwright/test";
import { transitionsDone } from "./helpers";

// The table photo behind every view (src/components/Table.tsx): served from the site itself, hidden from
// screen readers, and the landing fits on one screen without scrolling.
const search = (page: Page) => page.getByLabel("Sök på butik, ort eller postnummer");

async function turnOnDemo(page: Page) {
  await page.goto("./");
  await page.getByRole("switch", { name: "Demo" }).click();
  await expect(search(page)).toBeEnabled();
}

function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
}

test("alla bilder kommer från sajten själv", async ({ page, baseURL }) => {
  const hosts = new Set<string>();
  page.on("request", (request) => {
    if (request.resourceType() === "image") hosts.add(new URL(request.url()).host);
  });

  await turnOnDemo(page);
  await expect(page.getByTestId("table").locator("img").last()).toHaveJSProperty("complete", true);
  await search(page).fill("uppsala");
  await page.getByRole("button", { name: /Uppsala Centrum/ }).click();
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await transitionsDone(page);

  expect([...hosts]).toEqual([new URL(baseURL!).host]);
});

test("bordet är dold dekor för skärmläsare", async ({ page }) => {
  await page.goto("./");
  const images = page.locator('img[src*="/images/table-"]');
  await expect(images.first()).toBeAttached();

  const hidden = await images.evaluateAll((all) =>
    all.map((image) => image.getAttribute("alt") === "" && image.closest('[aria-hidden="true"]') !== null),
  );
  expect(hidden.length).toBeGreaterThan(1);
  expect(new Set(hidden)).toEqual(new Set([true]));
});

test("bordet blir suddigt bakom de inre vyerna", async ({ page }) => {
  await turnOnDemo(page);
  await expect(page.getByTestId("table")).toHaveAttribute("data-view", "landing");

  await search(page).fill("uppsala");
  await page.getByRole("button", { name: /Uppsala Centrum/ }).click();
  await expect(page.getByTestId("table")).toHaveAttribute("data-view", "inner");
});

test("startsidan får plats utan att skrolla, även med sökträffar", async ({ page }) => {
  await turnOnDemo(page);
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  await search(page).fill("e");
  await expect(page.getByRole("list", { name: "Sökresultat" })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});
