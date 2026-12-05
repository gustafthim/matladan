/**
 * What a visitor reads when something fails: a friendly heading and line that name what failed and, as far as the
 * app can tell, why, but never a status code or an API's message. Those stay in the technical message, which the
 * error notice keeps in a closed <details> (ErrorNotice.tsx).
 */

/** Why it failed, as far as the app can tell. */
export type FailureCause =
  /** No connection: the browser is offline, or the request never got an answer. */
  | "offline"
  /** The price source (Primat, behind the Worker's /stores and /offers). */
  | "prices"
  /** The recipe source (Tiny Plates, behind the Worker's /recipes). */
  | "recipes"
  /** Our own server: any other 5xx, or a timeout. */
  | "server"
  | "generic";

/** What failed: the view or form that shows the notice. */
export type FailureSurface = "stores" | "lunchboxes" | "own" | "week" | "shopping" | "done" | "feedback";

/** A failure as a view keeps it: why, for the friendly text, and the whole technical message for the details. */
export interface Failure {
  cause: FailureCause;
  technical: string;
}

export interface FriendlyCopy {
  heading: string;
  text: string;
}

// The Swedish copy, in one place. The heading says why; the line says what failed and what to do.

const HEADINGS: Record<FailureCause, string> = {
  offline: "Ingen internetanslutning",
  prices: "Vi når inte butikens erbjudanden just nu",
  recipes: "Vi når inte receptkällan just nu",
  server: "Vi har tekniska problem just nu",
  generic: "Något gick snett",
};

/** Where a surface needs its own heading for a cause: the store list comes from the price source too. */
const HEADING_FOR: Partial<Record<FailureSurface, Partial<Record<FailureCause, string>>>> = {
  stores: { prices: "Vi når inte butikslistan just nu" },
};

/** What could not be done, after "Vi kunde inte". */
const WHAT: Record<FailureSurface, string> = {
  stores: "hämta butikerna",
  lunchboxes: "hämta veckans matlådor",
  own: "hämta recept till dina varor",
  week: "hämta veckan",
  shopping: "hämta inköpslistan",
  done: "räkna ut vad veckan kostade",
  feedback: "skicka ditt svar",
};

/** What to do about it. */
const NEXT: Record<FailureCause, string> = {
  offline: "Kolla din anslutning och försök igen.",
  prices: "Försök igen om en stund.",
  recipes: "Försök igen om en stund.",
  server: "Försök igen om en stund.",
  generic: "Försök igen.",
};

export function friendlyCopy(surface: FailureSurface, cause: FailureCause): FriendlyCopy {
  return {
    heading: HEADING_FOR[surface]?.[cause] ?? HEADINGS[cause],
    text: `Vi kunde inte ${WHAT[surface]}. ${NEXT[cause]}`,
  };
}

export function failureOf(error: unknown, online = browserOnline()): Failure {
  return { cause: failureCause(error, online), technical: technicalMessage(error) };
}

/**
 * Why it failed, from what the error already carries: the Worker's error code names the source behind it
 * (`price_*` for Primat, `recipe_*` for Tiny Plates, api/src/errors.rs), and the status tells our server's
 * trouble from the rest.
 */
export function failureCause(error: unknown, online = browserOnline()): FailureCause {
  if (!online || isNetworkError(error)) return "offline";
  const { code, status } = details(error);
  if (code?.startsWith("price_")) return "prices";
  if (code?.startsWith("recipe_")) return "recipes";
  if (status !== undefined && (status >= 500 || status === 408)) return "server";
  return "generic";
}

/**
 * The TypeError fetch throws when the request got no answer at all, in each engine's words: Chromium's "Failed to
 * fetch", WebKit's "Load failed" and Firefox's "NetworkError when attempting to fetch resource." Any other
 * TypeError is a bug, not the network.
 */
export function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError && /failed to fetch|load failed|networkerror|network request failed/i.test(error.message);
}

/** Everything the error says, for the details: its name, the status and code, and the API's message. */
export function technicalMessage(error: unknown): string {
  if (!(error instanceof Error)) return String(error ?? "Okänt fel.") || "Okänt fel.";
  const { code, status } = details(error);
  const facts = [status !== undefined && `HTTP ${status}`, code].filter(Boolean).join(", ");
  const head = facts ? `${error.name} (${facts})` : error.name;
  return error.message ? `${head}: ${error.message}` : head;
}

/** The status and code the app's API errors carry (RecipesError, PrimatError, FeedbackError, DemoDataError). */
function details(error: unknown): { code?: string; status?: number } {
  if (typeof error !== "object" || error === null) return {};
  const { code, status } = error as { code?: unknown; status?: unknown };
  return {
    code: typeof code === "string" && code ? code : undefined,
    status: typeof status === "number" ? status : undefined,
  };
}

function browserOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}
