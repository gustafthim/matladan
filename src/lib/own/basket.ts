import type { Plan } from "@/lib/plan/plan";
import type { Recipe } from "@/lib/recipes/client";

/**
 * The week's recipes, and the basket's recipes from Mina fynd that the week doesn't have, as the basket
 * saved them. The week's views leave out a basket recipe that fell out of the week (its offers are over), but one
 * found for the visitor's own items was never in it: without this it would count in the Handla badge and be
 * missing from the list.
 */
export function withOwnRecipes(recipes: readonly Recipe[], plan: Plan): readonly Recipe[] {
  const own = Object.values(plan.recipes).filter(
    (recipe) => recipe.ownItems && !recipes.some((candidate) => candidate.id === recipe.id),
  );
  return own.length > 0 ? [...recipes, ...own] : recipes;
}
