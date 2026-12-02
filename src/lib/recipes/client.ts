/** One lunchbox idea, as the Matlådan recipe API (`api/`, a Cloudflare Worker) returns it. */
export interface Idea {
  id: string;
  title: string;
  url: string;
  source: string | null;
  matchedIngredients: string[];
  missingIngredients: string[];
}

export interface IdeasPage {
  recipes: Idea[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

export class RecipesError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "RecipesError";
  }
}

/** Set at build time by the deploy workflow from the Worker's workers.dev URL. */
export const RECIPES_API_URL = process.env.NEXT_PUBLIC_RECIPES_API_URL ?? "";

export async function fetchIdeas(
  ingredients: readonly string[],
  page: number,
  { baseUrl = RECIPES_API_URL, fetchFn = fetch }: { baseUrl?: string; fetchFn?: typeof fetch } = {},
): Promise<IdeasPage> {
  if (!baseUrl) {
    throw new RecipesError("Receptkällan är inte konfigurerad (NEXT_PUBLIC_RECIPES_API_URL saknas).", "not_configured");
  }

  const params = new URLSearchParams({ ingredients: ingredients.join(","), page: String(page) });
  const response = await fetchFn(`${baseUrl.replace(/\/$/, "")}/recipes?${params}`);
  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) throw errorFrom(response.status, body);
  if (!isIdeasPage(body)) throw new RecipesError("Oväntat svar från receptkällan.", "bad_response", response.status);
  return body;
}

function errorFrom(status: number, body: unknown): RecipesError {
  const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
  return new RecipesError(
    error?.message ?? `Receptkällan svarade med HTTP ${status}.`,
    error?.code ?? "http_error",
    status,
  );
}

function isIdeasPage(body: unknown): body is IdeasPage {
  const page = body as Partial<IdeasPage> | null;
  return Array.isArray(page?.recipes) && typeof page?.hasMore === "boolean";
}
