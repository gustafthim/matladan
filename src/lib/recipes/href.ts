/** The query parameter of Veckans matlådor that opens a recipe in the drawer. */
export const RECIPE_PARAM = "recept";

/**
 * A recipe's address: Veckans matlådor with the recipe open in its drawer. A query parameter, since a static
 * export has no page per recipe.
 */
export function recipeHref(id: string): string {
  return `/matlador/?${new URLSearchParams({ [RECIPE_PARAM]: id })}`;
}
