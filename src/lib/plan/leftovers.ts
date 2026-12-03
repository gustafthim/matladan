import { cleanProductName, type Pantry } from "@/lib/offers/ingredients";
import type { Recipe } from "@/lib/recipes/client";
import { servingsCount } from "@/lib/recipes/quantity";
import { MAX_PORTIONS, portionsOf, setPortions, type Plan } from "./plan";
import { lineUse, purchase, shoppingList, type LineUse } from "./shopping";

/**
 * What the week's packs leave over, and what to do about it: a lunchbox count that uses a pack up, how many
 * more lunchboxes a leftover makes, and the week's other recipes that would use one. Pure, and counted as the
 * shopping list counts: a product bought for two recipes is one stock.
 */

/** How many lunchboxes past the chosen count a suggestion looks, and the most more lunchboxes one offers. */
export const LOOK_AHEAD = 4;

/** A leftover of at most this share of its pack is used up. */
export const ALMOST_EMPTY = 0.1;

/**
 * The least of a leftover worth a word, in kronor where every product has a price (demo mode)… A pinch of
 * spice, half a garlic or the rest of a net of onions is less.
 */
export const MIN_KRONOR = 5;
/** …and as a share of its pack with real data, where only the offers have a price. */
export const MIN_SHARE = 0.2;

/** What one product's packs leave over after the week. */
export interface Leftover {
  /** The shopping list row's key. */
  key: string;
  /** The food, short and lower case: "nötfärs" for "Nötfärs 12 %". */
  name: string;
  /** As the shopping list shows it: "250 g". */
  text: string;
  /** In the pack's unit. */
  amount: number;
  /** Of one pack. */
  share: number;
  /** What it is worth, its share of the pack's price, where every product has a price (demo); else null. */
  kronor: number | null;
}

/** The drawer's hint for a recipe at the chosen count. */
export interface PortionHint {
  leftover: Leftover;
  /** More lunchboxes of the recipe the leftover covers, down to halves; 0 under half of one. */
  covers: number;
  /** A count a few lunchboxes up that uses the pack up without an extra pack of anything; null when none. */
  suggestion: number | null;
}

/** A leftover, and the basket recipe it makes the most more lunchboxes of. */
export interface LeftoverUse {
  leftover: Leftover;
  recipeId: string;
  title: string;
  /** More lunchboxes the leftover covers, down to halves: from ½ to LOOK_AHEAD. */
  covers: number;
  /** The whole lunchboxes of them the basket can take: 0 when only part of one. */
  add: number;
}

/** A recipe outside the basket that would use the basket's leftovers. */
export interface LeftoverMatch {
  /** The leftover it uses the most of. */
  leftover: Leftover;
  /** What it would use of all the leftovers, in kronor (demo) or shares of packs: the "Använder rester först" order. */
  worth: number;
  /** Kronor a lunchbox costs with the leftovers it uses taken as bought already; null without prices. */
  perServing: number | null;
}

/** How a product is bought, as the shopping list buys it. */
type Bought = Pick<LineUse, "price" | "usualPrice" | "offer"> & { pack: { amount: number; unit: string } };

interface Stock extends Bought {
  /** What the basket uses, in the pack's unit. */
  need: number;
}

interface Use extends Bought {
  /** What the recipe's own servings use, in the pack's unit. */
  amount: number;
}

/** The basket's leftovers, worth the most first; ties, and real data's shares, keep the shopping list's order. */
export function basketLeftovers(plan: Plan, recipes: readonly Recipe[], pantry: Pantry): Leftover[] {
  const rows = shoppingList(plan, recipes, pantry).flatMap((group) => group.rows);
  // With real data only the offers have a price, so a leftover's worth is its share of a pack alone.
  const priced = rows.every((row) => row.price !== null);
  const stock = stockOf(plan, recipes, pantry);
  return rows
    .flatMap((row): Leftover[] => {
      const product = stock.get(row.key);
      if (!row.leftover || !product) return [];
      const amount = leftOf(product);
      const share = amount / product.pack.amount;
      const name = cleanProductName(row.label) || row.label.toLocaleLowerCase("sv-SE");
      const kronor = priced ? share * (product.price ?? 0) : null;
      return [{ key: row.key, name, text: row.leftover, amount, share, kronor }];
    })
    .sort((a, b) => worth(b) - worth(a));
}

/**
 * The hint for a recipe the visitor is about to cook `chosen` lunchboxes of, counted against the whole basket
 * with the recipe in it at that count. It is about the leftover worth the most of those the recipe could use
 * up in a few lunchboxes more (½ to LOOK_AHEAD), and suggests the first count up to LOOK_AHEAD more that
 * leaves at most ALMOST_EMPTY of its pack and needs no extra pack of anything. Null when no leftover is worth
 * a word.
 */
export function portionHint(
  plan: Plan,
  recipes: readonly Recipe[],
  pantry: Pantry,
  recipe: Recipe,
  chosen: number,
): PortionHint | null {
  const all = recipes.some((candidate) => candidate.id === recipe.id) ? recipes : [...recipes, recipe];
  const uses = usesOf(recipe, pantry);
  const found = basketLeftovers(setPortions(plan, recipe.id, chosen), all, pantry)
    .filter((leftover) => leftover.share > ALMOST_EMPTY && worthAWord(leftover.kronor, leftover.share))
    .map((leftover) => ({ leftover, covers: coverage(leftover, uses.get(leftover.key), recipe) }))
    .find(({ covers }) => covers >= 0.5 && covers <= LOOK_AHEAD);
  if (!found) return null;

  const suggestion = usedUpAt(plan, all, pantry, recipe.id, chosen, found.leftover.key);
  return { ...found, suggestion };
}

/**
 * For each leftover worth a word, by row key: the basket recipe it makes the most more lunchboxes of, up to
 * LOOK_AHEAD (the first in the basket on a tie). A leftover that makes more of every recipe is a pantry's
 * kind (a bag of rice, a jar of spice), and one that makes under half a lunchbox is left out too.
 */
export function leftoverUses(plan: Plan, recipes: readonly Recipe[], pantry: Pantry): Map<string, LeftoverUse> {
  const basket = plan.items.flatMap((item) => {
    const recipe = recipes.find((candidate) => candidate.id === item.recipeId);
    return recipe ? [{ portions: item.portions, recipe, uses: usesOf(recipe, pantry) }] : [];
  });

  const found = new Map<string, LeftoverUse>();
  for (const leftover of basketLeftovers(plan, recipes, pantry)) {
    if (!worthAWord(leftover.kronor, leftover.share)) continue;
    let best: LeftoverUse | null = null;
    for (const { portions, recipe, uses } of basket) {
      const covers = coverage(leftover, uses.get(leftover.key), recipe);
      if (covers < 0.5 || covers > LOOK_AHEAD || (best && covers <= best.covers)) continue;
      const add = Math.min(Math.floor(covers), MAX_PORTIONS - portions);
      best = { leftover, recipeId: recipe.id, title: recipe.title, covers, add };
    }
    if (best) found.set(leftover.key, best);
  }
  return found;
}

/**
 * The week's recipes outside the basket that would use its leftovers, by recipe id. A recipe uses a leftover
 * when its own servings would take a part of it worth a word (MIN_KRONOR, or MIN_SHARE of a pack).
 */
export function leftoverMatches(plan: Plan, recipes: readonly Recipe[], pantry: Pantry): Map<string, LeftoverMatch> {
  const leftovers = basketLeftovers(plan, recipes, pantry);
  const matches = new Map<string, LeftoverMatch>();
  if (leftovers.length === 0) return matches;

  for (const recipe of recipes) {
    if (portionsOf(plan, recipe.id) > 0) continue;
    const uses = usesOf(recipe, pantry);
    const used = leftovers
      .map((leftover) => ({ leftover, ...usedPart(leftover, uses.get(leftover.key)) }))
      .filter(({ kronor, share }) => share > 0 && worthAWord(kronor, share));
    if (used.length === 0) continue;

    const top = used.reduce((best, entry) => (worth(entry) > worth(best) ? entry : best));
    const total = used.reduce((sum, entry) => sum + worth(entry), 0);
    const priced = used.every((entry) => entry.kronor !== null);
    const perServing = priced && recipe.cost ? Math.max(0, recipe.cost.perServing - total / servingsOf(recipe)) : null;
    matches.set(recipe.id, { leftover: top.leftover, worth: total, perServing });
  }
  return matches;
}

/** "½ matlåda", "1 matlåda", "1½ matlådor", "2 matlådor". */
export function boxesText(count: number): string {
  const whole = Math.floor(count);
  const number = count - whole >= 0.5 ? (whole === 0 ? "½" : `${whole}½`) : String(whole);
  return `${number} ${count > 1 ? "matlådor" : "matlåda"}`;
}

/** Kronor where there are prices, the share of a pack where there aren't. */
function worth({ kronor, share }: { kronor: number | null; share: number }): number {
  return kronor ?? share;
}

function worthAWord(kronor: number | null, share: number): boolean {
  return kronor === null ? share >= MIN_SHARE - 1e-9 : kronor >= MIN_KRONOR;
}

/** The first count up to LOOK_AHEAD more where the product is used up, if no product needs another pack first. */
function usedUpAt(
  plan: Plan,
  recipes: readonly Recipe[],
  pantry: Pantry,
  recipeId: string,
  chosen: number,
  key: string,
): number | null {
  const before = stockOf(setPortions(plan, recipeId, chosen), recipes, pantry);
  const last = Math.min(chosen + LOOK_AHEAD, MAX_PORTIONS);
  for (let count = chosen + 1; count <= last; count++) {
    const after = stockOf(setPortions(plan, recipeId, count), recipes, pantry);
    // More lunchboxes never need fewer packs: once one more is needed, every count past it needs it too.
    if ([...after].some(([other, product]) => packsOf(product) > packsOf(before.get(other) ?? product))) return null;
    const product = after.get(key)!;
    if (leftOf(product) / product.pack.amount <= ALMOST_EMPTY + 1e-9) return count;
  }
  return null;
}

/** More lunchboxes of the recipe the leftover covers, down to halves; 0 for a recipe that doesn't use it. */
function coverage(leftover: Leftover, use: Use | undefined, recipe: Recipe): number {
  if (!use || use.amount <= 0) return 0;
  const perBox = use.amount / servingsOf(recipe);
  return Math.floor((leftover.amount / perBox) * 2 + 1e-9) / 2;
}

/** What the recipe's own servings would take of the leftover: in kronor (or null) and as a share of a pack. */
function usedPart(leftover: Leftover, use: Use | undefined): { kronor: number | null; share: number } {
  const part = use && leftover.amount > 0 ? Math.min(use.amount, leftover.amount) / leftover.amount : 0;
  return { kronor: leftover.kronor === null ? null : part * leftover.kronor, share: part * leftover.share };
}

/** What the basket uses of every product with a known pack, by row key. */
function stockOf(plan: Plan, recipes: readonly Recipe[], pantry: Pantry): Map<string, Stock> {
  const stock = new Map<string, Stock>();
  for (const item of plan.items) {
    const recipe = recipes.find((candidate) => candidate.id === item.recipeId);
    if (!recipe) continue;
    const factor = item.portions / servingsOf(recipe);
    for (const [key, use] of usesOf(recipe, pantry)) {
      const product = stock.get(key) ?? { pack: use.pack, price: use.price, usualPrice: use.usualPrice, offer: use.offer, need: 0 };
      product.need += use.amount * factor;
      stock.set(key, product);
    }
  }
  return stock;
}

/**
 * What the recipe's own servings use of each product with a known pack, by row key. As in the shopping list,
 * only amounts in the pack's unit count, and lines of the same product add up.
 */
function usesOf(recipe: Recipe, pantry: Pantry): Map<string, Use> {
  const uses = new Map<string, Use>();
  for (const line of recipe.ingredients) {
    const use = lineUse(line, pantry);
    if (!use?.pack || !use.amount || use.amount.unit !== use.pack.unit) continue;
    const known = uses.get(use.key);
    if (known) known.amount += use.amount.amount;
    else {
      const { pack, price, usualPrice, offer } = use;
      uses.set(use.key, { amount: use.amount.amount, pack, price, usualPrice, offer });
    }
  }
  return uses;
}

function servingsOf(recipe: Recipe): number {
  return servingsCount(recipe.servings) ?? 1;
}

/** Whole packs, as the shopping list buys them: a whole multi-buy when it costs less than the packs needed. */
function packsOf(product: Stock): number {
  const needed = Math.max(1, Math.ceil(product.need / product.pack.amount - 1e-9));
  return purchase(needed, product.price, product.usualPrice, product.offer).packs ?? needed;
}

function leftOf(product: Stock): number {
  return packsOf(product) * product.pack.amount - product.need;
}
