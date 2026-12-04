import type { Recipe } from "@/lib/recipes/client";
import { servingsCount } from "@/lib/recipes/quantity";
import type { NearbyStore } from "@/lib/stores/nearby";

/** A store near the chosen one, with its recipes priced there, by recipe id. */
export interface Neighbour extends NearbyStore {
  recipes: ReadonlyMap<string, Recipe>;
}

/** Where a recipe line costs less than at the chosen store. */
export interface NearbyLine extends NearbyStore {
  /** Kronor less than at the chosen store, for the lunchboxes counted. */
  saving: number;
  /** It is the offer there that makes it cheaper; else the shelf price there is lower. */
  onOffer: boolean;
}

export interface NearbySavings {
  /** Per ingredient line, in the recipe's order: the store near that sells it for less, or null. */
  lines: Array<NearbyLine | null>;
  /** The stores the lines send the visitor to, nearest first. */
  stores: NearbyStore[];
  /** Kronor per lunchbox at the chosen store alone, and with the stores near. */
  perServing: { here: number; nearby: number };
  /** Kronor saved in all, for the lunchboxes counted. */
  saving: number;
  /** Whether it saves enough to say so by the recipe's price. */
  summarize: boolean;
  /** The one store near that saves the most on its own, and on which lines: the "Värt en omväg" card's. */
  best: StoreSaving;
}

/** What one store near saves on the recipe on its own, every line it sells for less counted. */
export interface StoreSaving extends NearbyStore {
  saving: number;
  /** Per ingredient line, in the recipe's order: what it saves there, or null. */
  lines: Array<NearbyLine | null>;
}

/** A line counts as cheaper from 5 kr and 10 % off: less is noise, and not worth another store. */
export const MIN_LINE_SAVING = 5;
export const MIN_LINE_SHARE = 0.1;
/** The summary by the price only from 10 kr off the recipe. */
export const MIN_RECIPE_SAVING = 10;
/** Nobody should walk to three stores for a lunchbox. */
export const MAX_EXTRA_STORES = 2;
/** "Värt en omväg" suggests a store only from 15 kr off the recipe: less isn't worth the walk. */
export const MIN_DETOUR_SAVING = 15;

/**
 * Whether `saving` off what costs `here` is worth another store: from 5 kr and 10 %. The one rule for a recipe
 * line and for a row of the shopping list, so the recipe and Handla never disagree on a single line.
 */
export function worthIt(saving: number, here: number): boolean {
  return saving >= MIN_LINE_SAVING && saving >= here * MIN_LINE_SHARE;
}

/**
 * What the stores near the chosen one save on the recipe: every line with a product, priced as the recipe is
 * (`cost.lines`: the offer first, a multi-buy only where the recipe reaches it, else the shelf price), compared
 * with the same line at each neighbour. So an offer there beats a shelf price here, and so does a chain that is
 * cheaper on the shelf. At most two stores are suggested, picked greedily by what each adds to the saving, and each line
 * goes to the cheapest of them. Kitchen staples are left out: nobody fetches salt from another store.
 * Null when no line is worth it. `portions` are the lunchboxes counted, the recipe's own servings by default.
 */
export function nearbySavings(recipe: Recipe, neighbours: readonly Neighbour[], portions?: number): NearbySavings | null {
  if (!recipe.cost) return null;
  const servings = servingsCount(recipe.servings) ?? 1;
  const factor = (portions ?? servings) / servings;

  const candidates = neighbours.map((neighbour) => lineSavings(recipe, neighbour, factor));
  const lines = pickStores(candidates);
  const stores = neighbours
    .filter((neighbour) => lines.some((line) => line?.store === neighbour.store))
    .map(({ store, distanceKm }) => ({ store, distanceKm }));
  if (stores.length === 0) return null;

  const saving = lines.reduce((sum, line) => sum + (line?.saving ?? 0), 0);
  const here = recipe.cost.perServing;
  return {
    lines,
    stores,
    perServing: { here, nearby: here - saving / factor / servings },
    saving,
    summarize: saving >= MIN_RECIPE_SAVING,
    best: bestStore(neighbours, candidates),
  };
}

/**
 * The store near worth a detour for the recipe: the one that saves the most on its own, when that is 15 kr or
 * more. Null when none is.
 */
export function detour(nearby: NearbySavings | null): StoreSaving | null {
  return nearby && nearby.best.saving >= MIN_DETOUR_SAVING ? nearby.best : null;
}

/** The neighbour whose lines save the most on their own; the nearer wins a tie, as they come nearest first. */
function bestStore(neighbours: readonly Neighbour[], candidates: ReadonlyArray<Array<NearbyLine | null>>): StoreSaving {
  const totals = candidates.map((lines) => lines.reduce((sum, line) => sum + (line?.saving ?? 0), 0));
  const top = totals.indexOf(Math.max(...totals));
  const { store, distanceKm } = neighbours[top];
  return { store, distanceKm, saving: totals[top], lines: candidates[top] };
}

/** Each line's saving at the neighbour, where it is worth it, else null. */
function lineSavings(recipe: Recipe, neighbour: Neighbour, factor: number): Array<NearbyLine | null> {
  const there = neighbour.recipes.get(recipe.id);
  return recipe.ingredients.map((line, index) => {
    const product = there?.ingredients[index]?.product;
    if (!there?.cost || !line.product || line.product.staple || product?.id !== line.product.id) return null;

    const here = recipe.cost!.lines[index] * factor;
    const saving = here - there.cost.lines[index] * factor;
    if (!worthIt(saving, here)) return null;
    return {
      store: neighbour.store,
      distanceKm: neighbour.distanceKm,
      saving,
      onOffer: there.cost.lines[index] < there.cost.usualLines[index],
    };
  });
}

/**
 * Up to two stores, greedily: each round the store that adds the most to the lines already won, and each line
 * to the store that saves the most on it. The nearer store wins a tie, as the neighbours come nearest first.
 */
function pickStores(candidates: ReadonlyArray<Array<NearbyLine | null>>): Array<NearbyLine | null> {
  let best: Array<NearbyLine | null> = candidates[0]?.map(() => null) ?? [];
  const left = [...candidates];
  for (let round = 0; round < MAX_EXTRA_STORES; round++) {
    const gains = left.map((lines) => lines.reduce((sum, line, index) => sum + gain(line, best[index]), 0));
    const top = gains.indexOf(Math.max(0, ...gains));
    if (top < 0 || gains[top] <= 0) break;
    best = best.map((current, index) => (gain(left[top][index], current) > 0 ? left[top][index] : current));
    left.splice(top, 1);
  }
  return best;
}

function gain(line: NearbyLine | null, current: NearbyLine | null): number {
  return Math.max(0, (line?.saving ?? 0) - (current?.saving ?? 0));
}
