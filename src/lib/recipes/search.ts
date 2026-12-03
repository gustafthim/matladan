import type { Pantry } from "@/lib/offers/ingredients";
import { fetchRecipes, type Recipe } from "./client";
import { byOfferShare, markOnSale, mergeRecipes } from "./onSale";

/** The recipe API, like Tiny Plates' /pantry behind it, takes at most 20 ingredients per call. */
export const MAX_PER_SEARCH = 20;

/**
 * The most pantry names searched. Each search costs two of Tiny Plates' 50 requests a day (the answer is
 * cached a week per set of names), so a large store's week costs ten. Names past it still mark lines.
 */
export const MAX_SEARCHED = 100;

/**
 * Every lunchbox recipe for the pantry, most of it on offer first. The first MAX_SEARCHED names (staples
 * first) are searched MAX_PER_SEARCH at a time, at once; then every line is marked with any food on offer
 * that names it, searched for or not. One failed search fails the week, so nothing shows half a pantry.
 */
export async function searchRecipes(
  pantry: Pantry,
  fetchBatch: (names: string[]) => Promise<Recipe[]> = (names) => fetchRecipes(names),
): Promise<Recipe[]> {
  const names = [...pantry.keys()];
  const answers = await Promise.all(batches(names.slice(0, MAX_SEARCHED), MAX_PER_SEARCH).map(fetchBatch));
  return byOfferShare(mergeRecipes(answers).map((recipe) => markOnSale(recipe, names)));
}

function batches<T>(values: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < values.length; start += size) result.push(values.slice(start, start + size));
  return result;
}
