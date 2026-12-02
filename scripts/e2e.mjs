// Builds the static export against a fake recipe API host that the Playwright tests intercept,
// then runs Playwright. Extra arguments are passed on to `playwright test`.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const env = { ...process.env, NEXT_PUBLIC_RECIPES_API_URL: "https://recipes.e2e.test" };

function runNode(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: "inherit", env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

runNode(require.resolve("next/dist/bin/next"), ["build"]);
runNode(require.resolve("@playwright/test/cli"), ["test", ...process.argv.slice(2)]);
