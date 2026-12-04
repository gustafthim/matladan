import { defineConfig, devices } from "@playwright/test";
import { TOUR_DONE } from "./tests/e2e/helpers";

const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}/matladan/`;

/** Runs against the static export in out/ — run `npm run build` first (`npm run test:e2e` does). */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Every test starts with the guided tour seen, so its bubbles never get in the way; tour.spec.ts clears it.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: TOUR_DONE }] },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    // Safari's engine at an iPhone's size: every browser on iOS renders with WebKit.
    { name: "iphone", use: { ...devices["iPhone 15"] } },
  ],
  webServer: {
    command: "node scripts/serve-static.mjs",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(port), PAGES_BASE_PATH: "/matladan" },
  },
});
