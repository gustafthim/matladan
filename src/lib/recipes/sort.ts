import type { Recipe } from "./client";

export type SortId = "match" | "cheap" | "quick" | "rating" | "onSale" | "leftovers";

/** One way to order the week's recipes. */
export interface Sort {
  id: SortId;
  label: string;
}

interface SortKey extends Sort {
  /** The value to sort by, or null when the recipe has none; those go last. */
  value: (recipe: Recipe) => number | null;
  direction: 1 | -1;
}

/** The order the recipes come in: best covered by the week's offers first. */
export const DEFAULT_SORT: Sort = { id: "match", label: "Bäst matchning" };

const SORT_KEYS: readonly SortKey[] = [
  { id: "cheap", label: "Billigast först", value: (recipe) => recipe.cost?.perServing ?? null, direction: 1 },
  { id: "quick", label: "Snabbast först", value: (recipe) => recipe.minutes.total, direction: 1 },
  { id: "rating", label: "Högst betyg", value: rating, direction: -1 },
  { id: "onSale", label: "Mest på rea", value: (recipe) => recipe.matchedIngredients.length, direction: -1 },
];

/**
 * The recipes that would use the basket's leftovers first: it needs the basket, so the list offers it
 * (`sortByValue`) only while the basket leaves something over.
 */
export const LEFTOVER_SORT: Sort = { id: "leftovers", label: "Använder rester först" };

/** The sorts worth offering for these recipes: the default, and each one that would change the order. */
export function availableSorts(recipes: readonly Recipe[]): Sort[] {
  const useful = SORT_KEYS.filter((key) => new Set(recipes.map(key.value).filter(isKnown)).size > 1);
  return [DEFAULT_SORT, ...useful.map(({ id, label }) => ({ id, label }))];
}

/** The recipes in the sort's order; ties, and recipes without a value (last), keep their order. */
export function sortRecipes(recipes: readonly Recipe[], id: SortId): Recipe[] {
  const key = SORT_KEYS.find((candidate) => candidate.id === id);
  return key ? sortByValue(recipes, key.value, key.direction) : [...recipes];
}

/** The recipes by a value, ascending (1) or descending (-1); ties, and recipes without one (last), keep their order. */
export function sortByValue(
  recipes: readonly Recipe[],
  value: (recipe: Recipe) => number | null,
  direction: 1 | -1,
): Recipe[] {
  return recipes
    .map((recipe, index) => ({ recipe, index, value: value(recipe) }))
    .sort((a, b) => compare(a.value, b.value, direction) || a.index - b.index)
    .map(({ recipe }) => recipe);
}

function compare(a: number | null, b: number | null, direction: 1 | -1): number {
  if (a === null || b === null) return (a === null ? 1 : 0) - (b === null ? 1 : 0);
  return (a - b) * direction;
}

/** The rating as a share of the best one, so ratings out of 5 and out of 10 compare; out of 5 if unsaid. */
function rating(recipe: Recipe): number | null {
  if (!recipe.rating) return null;
  const best = recipe.rating.best ?? 5;
  return best > 0 ? recipe.rating.value / best : null;
}

function isKnown(value: number | null): value is number {
  return value !== null;
}
