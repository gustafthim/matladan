import type { Recipe } from "./client";

/**
 * Words naming a dish's main ingredient or kind, most telling first: a protein says more about a dish
 * than its form ("Laxsoppa" is a fish dish before it is a soup). Matched as word parts, so "kycklingfilé"
 * and "laxsoppa" both count; the short words only at a word's start or end ("ost" but not "rostad").
 */
const EMOJI_BY_WORD: ReadonlyArray<[pattern: RegExp, emoji: string]> = [
  [/räk|scampi|skaldjur/, "🦐"],
  [/lax|torsk|sej|fisk|tonfisk|kolja|makrill|sill/, "🐟"],
  [/kyckling|kalkon/, "🍗"],
  [/köttfärs|nötfärs|biff|(^|\s)nöt|oxfilé|högrev/, "🥩"],
  [/bacon|fläsk|skinka/, "🥓"],
  [/korv|chorizo/, "🌭"],
  [/(^|\s)ägg|omelett|frittata/, "🍳"],
  [/halloumi|feta|mozzarella|parmesan|(^|\s)ost/, "🧀"],
  [/lins|böna|bönor|kikärt/, "🫘"],
  [/taco|tortilla|burrito|quesadilla/, "🌮"],
  [/pizza/, "🍕"],
  [/burgare/, "🍔"],
  [/pasta|spagetti|spaghetti|lasagne|penne|nudlar/, "🍝"],
  [/curry|(^|\s)dal(\s|$)/, "🍛"],
  [/soppa/, "🍲"],
  [/sallad|bowl/, "🥗"],
  [/ris(\s|$)|risotto|wok/, "🍚"],
  [/potatis/, "🥔"],
  [/broccoli|grönsak|vegetar|vegan/, "🥦"],
];

/** A lunchbox, for a recipe that names nothing above. */
export const DEFAULT_EMOJI = "🍱";

/**
 * An emoji for the card, from the dish's title or else its ingredients. It is decoration: the publishers'
 * photos may not be shown, and an emoji is drawn by the visitor's own system.
 */
export function recipeEmoji(recipe: Pick<Recipe, "title" | "matchedIngredients" | "missingIngredients">): string {
  const sources = [recipe.title, [...recipe.matchedIngredients, ...recipe.missingIngredients].join(" ")];
  for (const source of sources) {
    const text = source.toLocaleLowerCase("sv-SE");
    const found = EMOJI_BY_WORD.find(([pattern]) => pattern.test(text));
    if (found) return found[1];
  }
  return DEFAULT_EMOJI;
}
