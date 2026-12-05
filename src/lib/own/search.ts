import type { DemoData } from "@/lib/demo/data";
import { demoRecipes } from "@/lib/demo/week";
import type { Pantry } from "@/lib/offers/ingredients";
import { fetchRecipes, type IngredientLine, type Recipe } from "@/lib/recipes/client";
import { byOfferShare, hasWords } from "@/lib/recipes/onSale";
import { MAX_PER_SEARCH } from "@/lib/recipes/search";
import { sortByValue } from "@/lib/recipes/sort";
import { ownName, type OwnMatch } from "./items";

/**
 * The names one recipe search sends: the visitor's own items first, then the week's offers in the pantry's order
 * (lunchbox staples first, as Veckans matlådor sends them), without a name twice, at most `max` in all. Own items
 * always get their place; the offers fill what is left, and the rest is left out.
 */
export function ownQuery(items: readonly string[], offerNames: readonly string[], max = MAX_PER_SEARCH): string[] {
  const own = unique(items.map(ownName).filter(Boolean));
  const offers = offerNames.filter((name) => name && !own.includes(name));
  return unique([...own, ...offers]).slice(0, max);
}

/**
 * The recipe as Mina fynd shows it. The search found its lines by the visitor's items and the offers alike (the
 * Worker's `onSale`), so they are told apart here:
 * - `ownItems` names the items it uses, in the visitor's order: by the Worker's answer, or word for word in a line
 *   (whole words, as `markOnSale`: "paprika" is never paprikapulver).
 * - Each line's `onSale` keeps only the offers, and a line no offer covers yet is marked by the offers it names word
 *   for word, as `markOnSale` does in Veckans matlådor. So "Rea", "N på rea", the price and the shopping list mean
 *   what they mean everywhere else, also when the search sent no offers.
 * - What only the visitor's own items cover is at home: neither on offer nor to buy, for the item limit's filter.
 */
export function ownRecipe(recipe: Recipe, items: readonly string[], offerNames: readonly string[]): Recipe {
  const own = unique(items.map(ownName).filter(Boolean));
  const offers = new Set(offerNames);
  const used = new Set<string>();
  const marked: string[] = [];
  const ownOnly: string[] = [];

  const ingredients = recipe.ingredients.map((line): IngredientLine => {
    const mine = own.filter((name) => line.onSale.includes(name) || hasWords(line.text, name));
    mine.forEach((name) => used.add(name));
    const answered = line.onSale.filter((name) => offers.has(name));
    const onSale = answered.length > 0 ? answered : offerNames.filter((name) => hasWords(line.text, name));
    if (answered.length === 0 && onSale.length > 0) marked.push(line.text);
    if (mine.length > 0 && onSale.length === 0) ownOnly.push(line.text);
    return sameNames(onSale, line.onSale) ? line : { ...line, onSale };
  });

  const named = (texts: readonly string[]) => (name: string) => texts.some((text) => hasWords(text, name));
  const nowOnSale = named(marked);
  const onOffer = named(ingredients.filter((line) => line.onSale.length > 0).map((line) => line.text));
  const atHome = (name: string) => named(ownOnly)(name) && !onOffer(name);
  return {
    ...recipe,
    ingredients,
    matchedIngredients: [...recipe.matchedIngredients, ...recipe.missingIngredients.filter(nowOnSale)].filter(
      (name) => !atHome(name),
    ),
    missingIngredients: recipe.missingIngredients.filter((name) => !nowOnSale(name) && !atHome(name)),
    ownItems: items.filter((item) => used.has(ownName(item))),
  };
}

/** Most of the visitor's items first; as many as each other, in Veckans matlådor's order (most on offer first). */
export function byOwnItems(recipes: readonly Recipe[]): Recipe[] {
  return sortByValue(byOfferShare(recipes), (recipe) => recipe.ownItems?.length ?? 0, -1);
}

/**
 * The found recipes for Mina fynd: each told apart into own items and offers (`ownRecipe`), only those that use at
 * least one of the visitor's items, most of the items first. `offerNames` are the store's offers whether or not the
 * search sent them, so a line on offer is marked either way.
 */
export function ownRecipes(found: readonly Recipe[], items: readonly string[], offerNames: readonly string[]): Recipe[] {
  return byOwnItems(
    found.map((recipe) => ownRecipe(recipe, items, offerNames)).filter((recipe) => recipe.ownItems!.length > 0),
  );
}

/** "Någon av varorna" keeps them all; "Alla varor" only the recipes that use every one of the `count` items. */
export function matchingRecipes(recipes: readonly Recipe[], match: OwnMatch, count: number): readonly Recipe[] {
  if (match === "any") return recipes;
  return recipes.filter((recipe) => (recipe.ownItems?.length ?? 0) >= count);
}

/**
 * Recipes for the visitor's items, and with `withOffers` the week's offers too: one search of at most
 * MAX_PER_SEARCH names (`ownQuery`), so a press of "Visa recept" costs one Tiny Plates call. The pantry marks what
 * is on offer either way.
 */
export async function searchOwnRecipes(
  items: readonly string[],
  pantry: Pantry,
  withOffers: boolean,
  fetchBatch: (names: string[]) => Promise<Recipe[]> = (names) => fetchRecipes(names),
): Promise<Recipe[]> {
  const offerNames = [...pantry.keys()];
  return ownRecipes(await fetchBatch(ownQuery(items, withOffers ? offerNames : [])), items, offerNames);
}

/** The same in demo mode, with no request: every demo recipe priced at the store with its offers, kept by the items. */
export function demoOwnRecipes(
  data: DemoData,
  store: { chain: string; store_id: string },
  items: readonly string[],
  pantry: Pantry,
  now: Date = new Date(),
): Recipe[] {
  return ownRecipes(demoRecipes(data, store, now), items, [...pantry.keys()]);
}

function sameNames(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((name, index) => name === b[index]);
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
