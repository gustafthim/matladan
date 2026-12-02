import type { Recipe } from "./client";

/** One filter chip: a diet, a time limit or a category found in the week's recipes. */
export interface Filter {
  id: string;
  label: string;
  matches: (recipe: Recipe) => boolean;
}

const DIET_LABELS: ReadonlyArray<[diet: string, label: string]> = [
  ["vegetarian", "Vegetariskt"],
  ["vegan", "Veganskt"],
  ["pescatarian", "Pescetariskt"],
  ["glutenFree", "Glutenfritt"],
  ["dairyFree", "Mjölkfritt"],
];

/**
 * Tiny Plates sends categories as slugs without å, ä, ö or é ("matlada", "kvallsmat"); these are the ones
 * seen in its Swedish recipes, 2026-12-02. Any other slug is shown with its first letter capitalized.
 */
const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  matlada: "Matlåda",
  buffe: "Buffé",
  kvallsmat: "Kvällsmat",
  snabbmat: "Snabbmat",
  vickning: "Vickning",
};

export const QUICK_MINUTES = 30;

/** Categories shown as chips: the most common ones, and only those more than one recipe shares. */
export const MAX_CATEGORY_FILTERS = 8;

/** The chips worth showing for these recipes: only filters at least one recipe passes. */
export function availableFilters(recipes: readonly Recipe[]): Filter[] {
  const candidates = [...dietFilters(), quickFilter(), ...categoryFilters(recipes)];
  return candidates.filter((filter) => recipes.some(filter.matches));
}

function dietFilters(): Filter[] {
  return DIET_LABELS.map(([diet, label]) => ({
    id: `diet:${diet}`,
    label,
    matches: (recipe) => recipe.diets.includes(diet),
  }));
}

function quickFilter(): Filter {
  return {
    id: "time:quick",
    label: `Högst ${QUICK_MINUTES} min`,
    matches: (recipe) => recipe.minutes.total !== null && recipe.minutes.total <= QUICK_MINUTES,
  };
}

function categoryFilters(recipes: readonly Recipe[]): Filter[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const recipe of recipes) {
    for (const category of new Set(recipe.categories.map(normalize))) {
      const label = recipe.categories.find((raw) => normalize(raw) === category) ?? category;
      const entry = counts.get(category) ?? { label, count: 0 };
      entry.count++;
      counts.set(category, entry);
    }
  }

  return [...counts.entries()]
    .filter(([, { count }]) => count > 1)
    .sort(([, a], [, b]) => b.count - a.count)
    .slice(0, MAX_CATEGORY_FILTERS)
    .map(([category, { label }]) => ({
      id: `category:${category}`,
      label: CATEGORY_LABELS[category] ?? capitalize(label.replaceAll("-", " ")),
      matches: (recipe) => recipe.categories.some((raw) => normalize(raw) === category),
    }));
}

/**
 * The recipes matching every word of the search, in title, ingredients, categories or source, and every
 * chosen filter. Order is kept: best covered by the offers first.
 */
export function filterRecipes(recipes: readonly Recipe[], search: string, filters: readonly Filter[]): Recipe[] {
  const words = normalize(search).split(/\s+/).filter(Boolean);
  return recipes.filter(
    (recipe) => filters.every((filter) => filter.matches(recipe)) && matchesWords(recipe, words),
  );
}

function matchesWords(recipe: Recipe, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const haystack = normalize(
    [
      recipe.title,
      recipe.source ?? "",
      ...recipe.categories,
      ...recipe.matchedIngredients,
      ...recipe.missingIngredients,
      ...recipe.ingredients.map((line) => line.text),
    ].join(" "),
  );
  return words.every((word) => haystack.includes(word));
}

function normalize(text: string): string {
  return text.trim().toLocaleLowerCase("sv-SE");
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("sv-SE") + text.slice(1);
}
