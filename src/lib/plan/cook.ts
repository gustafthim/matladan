import type { Recipe } from "@/lib/recipes/client";
import type { Plan } from "./plan";

export interface CookItem {
  recipeId: string;
  portions: number;
  /** The recipe to cook from, or null when the plan has none saved and the week isn't at hand. */
  recipe: Recipe | null;
}

/**
 * The basket's recipes to cook, in basket order: each from the snapshot the plan saved, or, for a plan stored
 * before snapshots, from the week when this page load has it.
 */
export function cookItems(plan: Plan, week?: { recipes: readonly Recipe[] }): CookItem[] {
  return plan.items.map(({ recipeId, portions }) => ({
    recipeId,
    portions,
    recipe: plan.recipes[recipeId] ?? week?.recipes.find((recipe) => recipe.id === recipeId) ?? null,
  }));
}
