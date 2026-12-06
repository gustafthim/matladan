import type { Pantry } from "@/lib/offers/ingredients";
import type { Neighbour } from "@/lib/offers/nearby";
import type { Recipe } from "@/lib/recipes/client";
import { servingsCount } from "@/lib/recipes/quantity";
import type { LunchboxPrice, Plan } from "./plan";
import { lineUse, shoppingList, weekTotals } from "./shopping";

/** A basket recipe's lunchboxes and their part of what the week cost. */
export interface RecipeCost {
  recipe: Recipe;
  portions: number;
  /** Its share of every row bought for it, by what it uses of the row; rows at home and without a price left out. */
  cost: number;
}

/**
 * What each of the basket's recipes cost of the week's shopping, the rows counted as the shopping list buys
 * them. A row shared by recipes is split by what each uses of it, in the row's pack unit (or the first unit
 * the recipes state); when they state no amount in it, evenly. The parts add up to `weekTotals(…).cost`.
 * A row bought at an extra store near (`extra`) counts at its price there, as the shopping list buys it.
 */
export function recipeCosts(
  plan: Plan,
  recipes: readonly Recipe[],
  pantry: Pantry,
  extra: readonly Neighbour[] = [],
): RecipeCost[] {
  const rows = new Map(
    shoppingList(plan, recipes, pantry, extra)
      .flatMap((group) => group.rows)
      .map((row) => [row.key, row]),
  );
  const home = new Set(plan.home);
  const basket = plan.items.flatMap((item) => {
    const recipe = recipes.find((candidate) => candidate.id === item.recipeId);
    return recipe ? [{ recipe, portions: item.portions }] : [];
  });

  const uses = usesByRow(basket, pantry);
  const costs = new Map(basket.map(({ recipe }) => [recipe.id, 0]));
  for (const [key, use] of uses) {
    const cost = rows.get(key)?.cost;
    if (cost === null || cost === undefined || home.has(key)) continue;
    const weights = [...use.byRecipe].map(([id, amounts]) => [id, amounts.get(use.unit ?? "") ?? 0] as const);
    const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [id, weight] of weights) {
      const share = total > 0 ? weight / total : 1 / weights.length;
      costs.set(id, costs.get(id)! + cost * share);
    }
  }
  return basket.map(({ recipe, portions }) => ({ recipe, portions, cost: costs.get(recipe.id)! }));
}

/**
 * What a lunchbox of each basket recipe costs without what is at home, by recipe id: its part of the week's
 * cost (recipeCosts) over its lunchboxes. Exact when the week's totals are (demo mode).
 */
export function lunchboxPrices(
  plan: Plan,
  recipes: readonly Recipe[],
  pantry: Pantry,
  extra: readonly Neighbour[] = [],
): Record<string, LunchboxPrice> {
  const { exact } = weekTotals(shoppingList(plan, recipes, pantry, extra), plan.home);
  return Object.fromEntries(
    recipeCosts(plan, recipes, pantry, extra).map(({ recipe, portions, cost }) => [
      recipe.id,
      { kronor: cost / portions, exact },
    ]),
  );
}

interface RowUse {
  /** The unit shares are counted in: the pack's, or the first one stated. */
  unit: string | null;
  /** What each recipe's lunchboxes use of the row, by unit. */
  byRecipe: Map<string, Map<string, number>>;
}

/** What each recipe's lunchboxes use of each row, by the row's key. */
function usesByRow(basket: ReadonlyArray<{ recipe: Recipe; portions: number }>, pantry: Pantry): Map<string, RowUse> {
  const uses = new Map<string, RowUse>();
  for (const { recipe, portions } of basket) {
    const factor = portions / (servingsCount(recipe.servings) ?? 1);
    for (const line of recipe.ingredients) {
      const use = lineUse(line, pantry);
      if (!use) continue;
      const row = uses.get(use.key) ?? { unit: use.pack?.unit ?? null, byRecipe: new Map() };
      const amounts = row.byRecipe.get(recipe.id) ?? new Map<string, number>();
      if (use.amount) {
        row.unit ??= use.amount.unit;
        amounts.set(use.amount.unit, (amounts.get(use.amount.unit) ?? 0) + use.amount.amount * factor);
      }
      row.byRecipe.set(recipe.id, amounts);
      uses.set(use.key, row);
    }
  }
  return uses;
}
