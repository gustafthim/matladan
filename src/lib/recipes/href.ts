/** The recipe view's address. A query parameter, since a static export has no page per recipe. */
export function recipeHref(id: string): string {
  return `/matlador/recept/?${new URLSearchParams({ id })}`;
}
