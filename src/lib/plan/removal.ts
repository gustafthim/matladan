/**
 * Taking a recipe out of the basket, and putting it back with "Ångra". Kept apart from plan.ts, which knows
 * nothing of the shopping list: a removal also forgets the ticks of the rows only that recipe needed.
 */

import type { Pantry } from "@/lib/offers/ingredients";
import type { Recipe } from "@/lib/recipes/client";
import { removeItem, SLOTS, type Plan } from "./plan";
import { shoppingList } from "./shopping";

/**
 * The plan without the recipe: its lunchboxes, its days, its snapshot, and the "I korgen" and "Hemma" ticks of
 * the rows that no other basket recipe needs. Those rows leave the list, and a tick left behind would come back
 * on them if the recipe were put in the basket again later. A row other recipes share keeps its tick.
 */
export function removeRecipe(plan: Plan, recipeId: string, recipes: readonly Recipe[], pantry: Pantry): Plan {
  const after = removeItem(plan, recipeId);
  const kept = new Set(rowKeys(after, recipes, pantry));
  const gone = new Set(rowKeys(plan, recipes, pantry).filter((key) => !kept.has(key)));
  if (gone.size === 0) return after;
  return {
    ...after,
    checked: after.checked.filter((key) => !gone.has(key)),
    home: after.home.filter((key) => !gone.has(key)),
  };
}

/**
 * The recipe back as it was in `before`: in its place in the basket, with its count, its snapshot, its saved
 * price, whether it was cooked, the days it had that are still free and the ticks its removal forgot. Built on
 * the plan as it is now rather than by putting `before` back, so a row ticked or put back in the seconds before
 * "Ångra" stays as it was put. A recipe that is in the basket again already is left as it is.
 */
export function restoreRecipe(
  plan: Plan,
  before: Plan,
  recipeId: string,
  recipes: readonly Recipe[],
  pantry: Pantry,
): Plan {
  const at = before.items.findIndex((item) => item.recipeId === recipeId);
  if (at === -1 || plan.items.some((item) => item.recipeId === recipeId)) return plan;

  const items = [...plan.items.slice(0, at), before.items[at], ...plan.items.slice(at)];
  const snapshot = before.recipes[recipeId];
  const snapshots = snapshot ? { ...plan.recipes, [recipeId]: snapshot } : plan.recipes;
  const price = before.prices[recipeId];
  // A row the list has now was never forgotten: whatever side it is on was chosen since.
  const listed = new Set(rowKeys(plan, recipes, pantry));
  const forgotten = (key: string) => !listed.has(key);
  return {
    ...plan,
    items,
    slots: restoreSlots(plan.slots, before.slots, recipeId),
    recipes: snapshots,
    cooked: before.cooked.includes(recipeId) ? [...plan.cooked, recipeId] : plan.cooked,
    prices: price ? { ...plan.prices, [recipeId]: price } : plan.prices,
    checked: restoreKeys(plan.checked, before.checked, forgotten),
    home: restoreKeys(plan.home, before.home, forgotten),
  };
}

/** The keys of the plan's shopping list rows. Extra stores move a row but keep its key, so they don't matter. */
function rowKeys(plan: Plan, recipes: readonly Recipe[], pantry: Pantry): string[] {
  return shoppingList(plan, recipes, pantry).flatMap((group) => group.rows.map((row) => row.key));
}

/** The recipe's days from before, those another recipe hasn't taken since. */
function restoreSlots(now: Plan["slots"], before: Plan["slots"], recipeId: string): Plan["slots"] {
  const slots = { ...now };
  for (const slot of SLOTS) {
    if (before[slot] === recipeId && !slots[slot]) slots[slot] = recipeId;
  }
  return slots;
}

/**
 * The keys of now, with those of before that `forgotten` brings back, in before's order: with nothing changed
 * in between, the list is the one before, exactly.
 */
function restoreKeys(now: readonly string[], before: readonly string[], forgotten: (key: string) => boolean): string[] {
  const back = before.filter((key) => now.includes(key) || forgotten(key));
  return [...back, ...now.filter((key) => !before.includes(key))];
}
