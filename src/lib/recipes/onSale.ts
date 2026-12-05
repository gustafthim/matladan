import type { Recipe } from "./client";

/**
 * One recipe from several searches as one: a recipe found by two batches of the pantry has what either
 * found on offer. The lines are the same recipe's, in the same order, so they are merged by place.
 */
export function mergeRecipes(answers: readonly (readonly Recipe[])[]): Recipe[] {
  const merged = new Map<string, Recipe>();
  for (const recipe of answers.flat()) {
    const seen = merged.get(recipe.id);
    merged.set(recipe.id, seen ? combine(seen, recipe) : recipe);
  }
  return [...merged.values()];
}

function combine(a: Recipe, b: Recipe): Recipe {
  const matched = unique([...a.matchedIngredients, ...b.matchedIngredients]);
  return {
    ...a,
    matchedIngredients: matched,
    missingIngredients: a.missingIngredients.filter((name) => !matched.includes(name)),
    ingredients: a.ingredients.map((line, index) => ({
      ...line,
      onSale: unique([...line.onSale, ...(b.ingredients[index]?.onSale ?? [])]),
    })),
  };
}

/**
 * The recipe with each line that nothing covers yet marked by the pantry names it contains word for word,
 * so food on offer that wasn't searched for still shows ("1 röd paprika" by "paprika röd"). Whole words
 * only: "smör" never claims "smörgås", "paprika" never claims "paprikapulver". An ingredient a marked line
 * names moves from missing to matched.
 */
export function markOnSale(recipe: Recipe, pantryNames: readonly string[]): Recipe {
  const newlyMarked: string[] = [];
  const ingredients = recipe.ingredients.map((line) => {
    if (line.onSale.length > 0) return line;
    const onSale = pantryNames.filter((name) => hasWords(line.text, name));
    if (onSale.length === 0) return line;
    newlyMarked.push(line.text);
    return { ...line, onSale };
  });
  if (newlyMarked.length === 0) return recipe;

  const nowOnSale = (name: string) => newlyMarked.some((text) => hasWords(text, name));
  return {
    ...recipe,
    ingredients,
    matchedIngredients: [...recipe.matchedIngredients, ...recipe.missingIngredients.filter(nowOnSale)],
    missingIngredients: recipe.missingIngredients.filter((name) => !nowOnSale(name)),
  };
}

/** How much of what the recipe needs is on offer, from 0 to 1. */
export function onOfferShare(recipe: Recipe): number {
  const counted = recipe.matchedIngredients.length + recipe.missingIngredients.length;
  return counted === 0 ? 0 : recipe.matchedIngredients.length / counted;
}

/** Most of it on offer first; recipes as good as each other keep their order. */
export function byOfferShare(recipes: readonly Recipe[]): Recipe[] {
  return [...recipes].sort((a, b) => onOfferShare(b) - onOfferShare(a));
}

/** Every word of `phrase` is a whole word of `text`. */
export function hasWords(text: string, phrase: string): boolean {
  const textWords = new Set(words(text));
  const phraseWords = words(phrase);
  return phraseWords.length > 0 && phraseWords.every((word) => textWords.has(word));
}

function words(text: string): string[] {
  return text
    .toLocaleLowerCase("sv-SE")
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
