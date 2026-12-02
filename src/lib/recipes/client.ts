import { API_URL } from "@/lib/api";

/** One line of a recipe's ingredient list. */
export interface IngredientLine {
  /** As the recipe shows it, such as "400 g kycklingbröst". */
  text: string;
  group: string | null;
  note: string | null;
  optional: boolean;
  /** The pantry names (cleaned offer names) that cover this line; empty when nothing on offer does. */
  onSale: string[];
}

export interface Step {
  text: string;
  group: string | null;
}

/** One lunchbox recipe, as the Matlådan API (`api/`, a Cloudflare Worker) returns it. */
export interface Recipe {
  id: string;
  title: string;
  url: string;
  source: string | null;
  description: string | null;
  servings: string | null;
  minutes: { prep: number | null; cook: number | null; total: number | null };
  rating: { value: number; best: number | null; count: number } | null;
  categories: string[];
  /** Tiny Plates' diet names: vegetarian, vegan, pescatarian, glutenFree, dairyFree. */
  diets: string[];
  matchedIngredients: string[];
  missingIngredients: string[];
  ingredients: IngredientLine[];
  steps: Step[];
  notes: string[];
  /** Only in demo mode, where every ingredient has a price: kronor per lunchbox, and per ingredient line. */
  cost?: RecipeCost;
}

export interface RecipeCost {
  perServing: number;
  /** What each line's share of its pack costs, in `ingredients` order. */
  lines: number[];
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

/** Every lunchbox recipe for the pantry, best covered first. */
export async function fetchRecipes(
  ingredients: readonly string[],
  { baseUrl = API_URL, fetchFn = fetch }: { baseUrl?: string; fetchFn?: typeof fetch } = {},
): Promise<Recipe[]> {
  if (!baseUrl) {
    throw new RecipesError("Receptkällan är inte konfigurerad (NEXT_PUBLIC_API_URL saknas).", "not_configured");
  }

  const params = new URLSearchParams({ ingredients: ingredients.join(",") });
  const response = await fetchFn(`${baseUrl.replace(/\/$/, "")}/recipes?${params}`);
  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) throw errorFrom(response.status, body);
  const recipes = (body as { recipes?: unknown } | null)?.recipes;
  if (!Array.isArray(recipes)) throw new RecipesError("Oväntat svar från receptkällan.", "bad_response", response.status);
  return recipes as Recipe[];
}

function errorFrom(status: number, body: unknown): RecipesError {
  const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
  return new RecipesError(
    error?.message ?? `Receptkällan svarade med HTTP ${status}.`,
    error?.code ?? "http_error",
    status,
  );
}
