// Lists the visitors' feedback from the Worker's FEEDBACK KV namespace, oldest first, with the owner's own
// wrangler login (`npx wrangler login` once). Read-only: it lists the `feedback:` keys and gets each one.
//
//   npm run feedback
//   FEEDBACK_NAMESPACE_ID=<id> npm run feedback   # if wrangler can't find the namespace by its binding
//
// The namespace is created by the first deploy after the FEEDBACK binding was added (api/wrangler.toml); its
// id is in the Cloudflare dashboard under Workers KV, or in `npx wrangler kv namespace list`.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// The version deploy.yml deploys with.
const WRANGLER = "wrangler@4.170.0";
const api = fileURLToPath(new URL("../api/", import.meta.url));
const target = process.env.FEEDBACK_NAMESPACE_ID
  ? ["--namespace-id", process.env.FEEDBACK_NAMESPACE_ID]
  : ["--binding", "FEEDBACK"];

/** `npm exec` through the npm that runs this script (`npm run feedback`), so no shell is needed on Windows. */
function wrangler(args) {
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error("Kör skriptet med npm run feedback.");
  const command = ["exec", "--yes", "--", WRANGLER, ...args, ...target, "--remote"];
  const result = spawnSync(process.execPath, [npm, ...command], { cwd: api, encoding: "utf8" });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout);
    process.exit(result.status ?? 1);
  }
  return result.stdout;
}

const keys = JSON.parse(wrangler(["kv", "key", "list", "--prefix", "feedback:"]))
  .map((key) => key.name)
  .sort();

if (keys.length === 0) {
  console.log("Ingen feedback än.");
  process.exit(0);
}

const entries = keys.map((key) => JSON.parse(wrangler(["kv", "key", "get", key, "--text"])));
for (const { at, rating, chain, demo, comment } of entries) {
  const context = [chain, demo && "demo"].filter(Boolean).join(", ");
  console.log(`${at}  ${rating}/5${context ? `  (${context})` : ""}${comment ? `\n  ${comment}` : ""}`);
}
const average = entries.reduce((sum, entry) => sum + entry.rating, 0) / entries.length;
console.log(`\n${entries.length} svar, snitt ${average.toFixed(1)} av 5.`);
