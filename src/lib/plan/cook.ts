import type { Recipe } from "@/lib/recipes/client";
import type { LunchboxPrice, Plan } from "./plan";

export interface CookItem {
  recipeId: string;
  portions: number;
  /** The recipe to cook from, or null when the plan has none saved and the week isn't at hand. */
  recipe: Recipe | null;
  /** What a lunchbox cost, saved when the shopping list was done; null when it never was (an older basket). */
  price: LunchboxPrice | null;
}

/**
 * The basket's recipes still to cook, in basket order: each from the snapshot the plan saved, or, for a plan
 * stored before snapshots, from the week when this page load has it. Those cooked are left out.
 */
export function cookItems(plan: Plan, week?: { recipes: readonly Recipe[] }): CookItem[] {
  return plan.items
    .filter(({ recipeId }) => !plan.cooked.includes(recipeId))
    .map(({ recipeId, portions }) => ({
      recipeId,
      portions,
      recipe: plan.recipes[recipeId] ?? week?.recipes.find((recipe) => recipe.id === recipeId) ?? null,
      price: plan.prices[recipeId] ?? null,
    }));
}
