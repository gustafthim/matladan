/**
 * Matlådan's API (`api/`, a Cloudflare Worker): recipes from Tiny Plates, and Primat's stores and offers,
 * since Primat's key is a secret that stays in the Worker. The deploy workflow sets both values at build
 * time, and Next inlines NEXT_PUBLIC_ variables into the bundle.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

/** True when the deploy gave the Worker a Primat key; otherwise the app serves its mock stores and offers. */
export const PRIMAT_ENABLED = process.env.NEXT_PUBLIC_PRIMAT_ENABLED === "true";

/**
 * The commit this app was built from, which the deploy also gives the API it was built against (two slots,
 * `.github/workflows/deploy.yml`). Empty in local and e2e-less builds: then nothing is checked.
 */
export const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? "";

/** The header the Worker names its build in (`api/src/cors.rs`). */
export const BUILD_HEADER = "X-Matladan-Build";

/** The build the page last reloaded itself for, so a stale page served from the cache can't loop. */
export const RELOADED_FOR_KEY = "matladan:reloaded-for";

interface BuildCheck {
  build?: string;
  storage?: Pick<Storage, "getItem" | "setItem">;
  reload?: () => void;
}

/**
 * After an API response: an API on another build means this page outlived two deploys and its slot now runs
 * newer code, so the page reloads to get the app built for it. What the visitor saved is in localStorage and
 * stays. Once per build: if the reload still gives an old page (the browser's cache), it carries on as it is.
 */
export function checkBuild(
  response: Pick<Response, "headers">,
  { build = BUILD_ID, storage = globalThis.sessionStorage, reload = () => window.location.reload() }: BuildCheck = {},
): void {
  const served = response.headers.get(BUILD_HEADER);
  if (!build || !served || served === build) return;
  if (storage?.getItem(RELOADED_FOR_KEY) === served) return;
  storage?.setItem(RELOADED_FOR_KEY, served);
  reload();
}
