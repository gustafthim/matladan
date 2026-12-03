import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("./");
});

test("visar startsidan med butiksväljaren", async ({ page }) => {
  await expect(page).toHaveTitle("Matlådan");
  await expect(page.getByRole("heading", { level: 1, name: "matlådan" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Välj din matbutik" })).toBeVisible();
  // Only the big wordmark: no header wordmark and no tagline on the landing.
  await expect(page.getByRole("link", { name: "matlådan" })).toHaveCount(0);
  await expect(page.getByRole("banner").getByText("matlådan")).toBeHidden();
  await expect(page.getByText("Veckans fynd, färdiga matlådor")).toHaveCount(0);
});

test("sökresultaten flyter över sidan utan att flytta den", async ({ page }) => {
  const picker = page.getByRole("region", { name: "Välj din matbutik" });
  const before = await picker.boundingBox();

  await page.getByLabel("Sök på butik, ort eller postnummer").fill("e");
  const list = page.getByRole("list", { name: "Sökresultat" });
  await expect(list).toBeVisible();

  expect(await picker.boundingBox()).toEqual(before);
  const listBox = await list.boundingBox();
  expect(listBox!.y + listBox!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
});

test("söker på ort och listar matchande butiker", async ({ page }) => {
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("uppsala");

  const results = page.getByRole("list", { name: "Sökresultat" }).getByRole("button");
  await expect(results).toHaveCount(2);
  await expect(page.getByRole("status")).toHaveText("2 butiker hittades.");
});

test("söker på kedja och postnummer utan mellanslag", async ({ page }) => {
  const search = page.getByLabel("Sök på butik, ort eller postnummer");

  await search.fill("hemköp");
  await expect(page.getByRole("button", { name: /Hemköp Provtorget/ })).toBeVisible();

  await search.fill("75320");
  await expect(page.getByRole("button", { name: /ICA Nära Exempelgatan/ })).toBeVisible();
});

test("meddelar när inga butiker matchar", async ({ page }) => {
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("finnsinte");

  await expect(page.getByRole("status")).toHaveText("Inga butiker matchar sökningen.");
  await expect(page.getByRole("list", { name: "Sökresultat" })).toHaveCount(0);
});

test("landningssidan scrollar inte, inte ens med många sökträffar", async ({ page }) => {
  const fitsWindow = () =>
    page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight);
  expect(await fitsWindow()).toBe(true);

  await page.getByLabel("Sök på butik, ort eller postnummer").fill("e");
  await expect(page.getByRole("list", { name: "Sökresultat" })).toBeVisible();

  expect(await fitsWindow()).toBe(true);
});

test("en vald butik öppnar veckans matlådor i en egen vy, med en övergång", async ({ page }) => {
  await page.evaluate(() => {
    const original = document.startViewTransition.bind(document);
    Object.assign(window, { viewTransitions: 0 });
    document.startViewTransition = ((...args: Parameters<typeof original>) => {
      (window as unknown as { viewTransitions: number }).viewTransitions++;
      return original(...args);
    }) as typeof document.startViewTransition;
  });

  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();

  await expect(page).toHaveURL(/\/matladan\/matlador\/$/);
  await expect(page.getByRole("heading", { name: "Veckans matlådor" })).toBeVisible();
  await expect(page.getByTestId("chosen-store")).toContainText("Willys Exempelcentrum");
  expect(await page.evaluate(() => (window as unknown as { viewTransitions: number }).viewTransitions)).toBe(1);
});

test("minns butiken efter omladdning och kan byta", async ({ page }) => {
  await page.getByLabel("Sök på butik, ort eller postnummer").fill("willys");
  await page.getByRole("button", { name: /Willys Exempelcentrum/ }).click();
  await expect(page).toHaveURL(/\/matlador\/$/);

  await page.reload();
  await expect(page.getByTestId("chosen-store")).toContainText("Willys Exempelcentrum");

  await page.getByRole("button", { name: "Byt butik" }).click();
  await expect(page).toHaveURL(/\/matladan\/$/);
  await expect(page.getByRole("heading", { name: "Välj din matbutik" })).toBeVisible();
  await expect(page.getByLabel("Sök på butik, ort eller postnummer")).toBeVisible();
});

test("kan väljas med bara tangentbordet", async ({ page }) => {
  const search = page.getByLabel("Sök på butik, ort eller postnummer");
  await search.fill("lidl");
  await expect(page.getByRole("button", { name: /Lidl Testgatan/ })).toBeVisible();

  await search.press("Tab");
  await expect(page.getByRole("button", { name: /Lidl Testgatan/ })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/matlador\/$/);
  await expect(page.getByTestId("chosen-store")).toContainText("Lidl Testgatan");
});
