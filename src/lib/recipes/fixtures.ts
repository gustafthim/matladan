import type { Recipe } from "./client";

/** A complete recipe for tests; override what the test is about. */
export function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: "r1",
    title: "Laxsallad",
    url: "https://example.test/lax",
    source: null,
    description: null,
    servings: null,
    minutes: { prep: null, cook: null, total: null },
    rating: null,
    categories: [],
    diets: [],
    matchedIngredients: ["laxfilé"],
    missingIngredients: [],
    ingredients: [],
    steps: [],
    notes: [],
    ...overrides,
  };
}
