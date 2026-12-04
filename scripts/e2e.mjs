// Builds the static export against a fake API host that the Playwright tests intercept, as `npm run build` does
// (scripts/flatten-segments.mjs included), then runs Playwright. Extra arguments are passed on to `playwright test`.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
// A build id, so the build check runs (src/lib/api.ts, checkBuild): the mocked API names none unless a test does.
const env = { ...process.env, NEXT_PUBLIC_API_URL: "https://api.e2e.test", NEXT_PUBLIC_BUILD_ID: "e2e" };

function runNode(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: "inherit", env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

runNode(require.resolve("next/dist/bin/next"), ["build"]);
runNode(fileURLToPath(new URL("./flatten-segments.mjs", import.meta.url)), []);
runNode(require.resolve("@playwright/test/cli"), ["test", ...process.argv.slice(2)]);
