import type { Recipe } from "./client";

/**
 * The kinds of dish a card can show, one illustration each: the main ingredient where the title or the
 * ingredients name one, else the form of the dish. "ovrigt" is a recipe that names none of them.
 */
export type RecipeKind =
  | "fisk"
  | "skaldjur"
  | "kyckling"
  | "kott"
  | "agg"
  | "baljvaxter"
  | "pasta"
  | "gryta"
  | "sallad"
  | "streetfood"
  | "ris"
  | "gront"
  | "ovrigt";

/**
 * Words naming a dish's main ingredient or kind, most telling first: a protein says more about a dish
 * than its form ("Laxsoppa" is a fish dish before it is a soup). Matched as word parts, so "kycklingfilé"
 * and "laxsoppa" both count; the short words only at a word's start or end ("ost" but not "rostad").
 */
const BY_WORD: ReadonlyArray<[pattern: RegExp, emoji: string, kind: RecipeKind]> = [
  [/räk|scampi|skaldjur/, "🦐", "skaldjur"],
  [/lax|torsk|sej|fisk|tonfisk|kolja|makrill|sill/, "🐟", "fisk"],
  [/kyckling|kalkon/, "🍗", "kyckling"],
  [/köttfärs|nötfärs|biff|(^|\s)nöt|oxfilé|högrev/, "🥩", "kott"],
  [/bacon|fläsk|skinka/, "🥓", "kott"],
  [/korv|chorizo/, "🌭", "kott"],
  [/(^|\s)ägg|omelett|frittata/, "🍳", "agg"],
  [/halloumi|feta|mozzarella|parmesan|(^|\s)ost/, "🧀", "gront"],
  [/lins|böna|bönor|kikärt/, "🫘", "baljvaxter"],
  [/taco|tortilla|burrito|quesadilla/, "🌮", "streetfood"],
  [/pizza/, "🍕", "streetfood"],
  [/burgare/, "🍔", "streetfood"],
  [/pasta|spagetti|spaghetti|lasagne|penne|nudlar/, "🍝", "pasta"],
  [/curry|(^|\s)dal(\s|$)/, "🍛", "gryta"],
  [/soppa/, "🍲", "gryta"],
  [/sallad|bowl/, "🥗", "sallad"],
  [/ris(\s|$)|risotto|wok/, "🍚", "ris"],
  [/potatis/, "🥔", "gront"],
  [/broccoli|grönsak|vegetar|vegan/, "🥦", "gront"],
];

/** A lunchbox, for a recipe that names nothing above. */
export const DEFAULT_EMOJI = "🍱";

type Recipeish = Pick<Recipe, "title" | "matchedIngredients" | "missingIngredients">;

/** The first row that names the dish: from its title, or else from its ingredients. */
function match(recipe: Recipeish) {
  const sources = [recipe.title, [...recipe.matchedIngredients, ...recipe.missingIngredients].join(" ")];
  for (const source of sources) {
    const text = source.toLocaleLowerCase("sv-SE");
    const found = BY_WORD.find(([pattern]) => pattern.test(text));
    if (found) return found;
  }
  return undefined;
}

/**
 * An emoji for the dish, from its title or else its ingredients. It is decoration: the publishers' photos may
 * not be shown, and an emoji is drawn by the visitor's own system.
 */
export function recipeEmoji(recipe: Recipeish): string {
  return match(recipe)?.[1] ?? DEFAULT_EMOJI;
}

/** The kind of dish, which picks the recipe card's colour and illustration. */
export function recipeKind(recipe: Recipeish): RecipeKind {
  return match(recipe)?.[2] ?? "ovrigt";
}
