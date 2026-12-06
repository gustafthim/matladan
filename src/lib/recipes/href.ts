/** The query parameter of a view with a recipe drawer (Matlådor, Laga) that opens a recipe in it. */
export const RECIPE_PARAM = "recept";

/** The query parameter of Matlådor's mode: `?lage=fynd` is Mina fynd, none is Veckans erbjudanden. */
export const MODE_PARAM = "lage";

/** Matlådor's two modes: recipes from the week's offers, or from the visitor's own items (Mina fynd). */
export type LunchboxMode = "offers" | "fynd";

/** The mode a `?lage=` value names; anything else is Veckans erbjudanden. */
export function modeOf(value: string | null): LunchboxMode {
  return value === "fynd" ? "fynd" : "offers";
}

/** Matlådor in a mode. */
export function lunchboxesHref(mode: LunchboxMode = "offers"): string {
  return mode === "fynd" ? `/matlador/?${new URLSearchParams({ [MODE_PARAM]: mode })}` : "/matlador/";
}

/**
 * A recipe's address: Matlådor, in the mode it was found in, with the recipe open in its drawer. A query parameter,
 * since a static export has no page per recipe.
 */
export function recipeHref(id: string, mode: LunchboxMode = "offers"): string {
  const params = new URLSearchParams(mode === "fynd" ? { [MODE_PARAM]: mode } : {});
  params.set(RECIPE_PARAM, id);
  return `/matlador/?${params}`;
}

/** A basket recipe open to cook from, in the drawer of the Laga view. */
export function cookHref(id: string): string {
  return `/matlador/laga/?${new URLSearchParams({ [RECIPE_PARAM]: id })}`;
}
