/** The query parameter of a view with a recipe drawer (Veckans matlådor, Laga) that opens a recipe in it. */
export const RECIPE_PARAM = "recept";

/**
 * A recipe's address: Veckans matlådor with the recipe open in its drawer. A query parameter, since a static
 * export has no page per recipe.
 */
export function recipeHref(id: string): string {
  return `/matlador/?${new URLSearchParams({ [RECIPE_PARAM]: id })}`;
}

/** A basket recipe open to cook from, in the drawer of the Laga view. */
export function cookHref(id: string): string {
  return `/matlador/laga/?${new URLSearchParams({ [RECIPE_PARAM]: id })}`;
}
