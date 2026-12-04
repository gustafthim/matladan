import type { Recipe } from "./client";

/** The filter menu's sections, in order. */
export type FilterGroup = "diet" | "price" | "effort" | "category";

/** One filter chip: a diet, a price or time limit, or a category found in the week's recipes. */
export interface Filter {
  id: string;
  label: string;
  group: FilterGroup;
  matches: (recipe: Recipe) => boolean;
}

/** Accessible names of the filter menu's sections. */
export const FILTER_GROUP_LABELS: Readonly<Record<FilterGroup, string>> = {
  diet: "Kost",
  price: "Pris",
  effort: "Tid och inköp",
  category: "Kategori",
};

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

/**
 * The top of the item limit's slider, where it means no limit: the limit is the most items to buy at full price
 * (not on offer, staples aside), from 1 up to this.
 */
export const MAX_ITEMS = 50;

export const ITEM_LIMIT_ID = "buy:max";

/** Price limits per lunchbox, in kronor; shown only when the recipes have prices (demo mode). */
export const PRICE_LIMITS = [30, 40];

/** Categories shown as chips: the most common ones, and only those more than one recipe shares. */
export const MAX_CATEGORY_FILTERS = 8;

/** The chips worth showing for these recipes: filters some recipe passes and some doesn't, so each narrows. */
export function availableFilters(recipes: readonly Recipe[]): Filter[] {
  const candidates = [...dietFilters(), ...priceFilters(), quickFilter(), ...categoryFilters(recipes)];
  const useful = candidates.filter((filter) => recipes.some(filter.matches) && !recipes.every(filter.matches));
  // A category named like a diet ("vegetariskt") would show the same chip twice; the diet, which is checked, wins.
  return useful.filter((filter, index) => useful.findIndex((other) => other.label === filter.label) === index);
}

function dietFilters(): Filter[] {
  return DIET_LABELS.map(([diet, label]) => ({
    id: `diet:${diet}`,
    label,
    group: "diet",
    matches: (recipe) => recipe.diets.includes(diet),
  }));
}

function quickFilter(): Filter {
  return {
    id: "time:quick",
    label: `Högst ${QUICK_MINUTES} min`,
    group: "effort",
    matches: (recipe) => recipe.minutes.total !== null && recipe.minutes.total <= QUICK_MINUTES,
  };
}

/** How many items the recipe needs to buy at full price: those not on offer, staples aside. */
export function itemsToBuy(recipe: Recipe): number {
  return recipe.missingIngredients.length;
}

/** Whether a limit on the items to buy narrows these recipes: some need more than others. */
export function offersItemLimit(recipes: readonly Recipe[]): boolean {
  return new Set(recipes.map(itemsToBuy)).size > 1;
}

/** The filter for at most `max` items to buy, or none at the slider's top, `MAX_ITEMS`, which means no limit. */
export function itemLimitFilter(max: number): Filter | null {
  if (max >= MAX_ITEMS) return null;
  return {
    id: ITEM_LIMIT_ID,
    label: `Högst ${max} ${max === 1 ? "vara" : "varor"} att köpa`,
    group: "effort",
    matches: (recipe) => itemsToBuy(recipe) <= max,
  };
}

function priceFilters(): Filter[] {
  return PRICE_LIMITS.map((limit) => ({
    id: `price:${limit}`,
    label: `Högst ${limit} kr/matlåda`,
    group: "price",
    matches: (recipe) => recipe.cost !== undefined && recipe.cost.perServing <= limit,
  }));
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
      group: "category" as const,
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

/** The filters by menu section, in the sections' order, leaving out empty sections but those in `keep`. */
export function groupFilters(
  filters: readonly Filter[],
  keep: readonly FilterGroup[] = [],
): Array<{ group: FilterGroup; filters: Filter[] }> {
  return (Object.keys(FILTER_GROUP_LABELS) as FilterGroup[])
    .map((group) => ({ group, filters: filters.filter((filter) => filter.group === group) }))
    .filter(({ group, filters: inGroup }) => inGroup.length > 0 || keep.includes(group));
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
