/**
 * The week's plan: the recipes in the basket with how many lunchboxes of each, which of them goes on which
 * day, and what has been ticked off while shopping. Plain data and pure updates, kept in localStorage.
 */

import type { Recipe } from "@/lib/recipes/client";

export const DAYS = [
  { id: "mon", label: "Måndag", short: "Mån" },
  { id: "tue", label: "Tisdag", short: "Tis" },
  { id: "wed", label: "Onsdag", short: "Ons" },
  { id: "thu", label: "Torsdag", short: "Tor" },
  { id: "fri", label: "Fredag", short: "Fre" },
  { id: "sat", label: "Lördag", short: "Lör" },
  { id: "sun", label: "Söndag", short: "Sön" },
] as const;

/**
 * The dates of the week `today` is in, Monday first. The plan isn't tied to dates, but it is this week's: the
 * offers it is built from end with it, so the calendar shows them.
 */
export function weekDates(today: Date): Date[] {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  return DAYS.map((_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index));
}

/**
 * The ISO 8601 week `today` is in, as "2026-W49": a week starts on a Monday and belongs to the year its
 * Thursday is in, so the last days of December can be week 1 of the next year.
 */
export function isoWeek(today: Date): string {
  const shift = 3 - ((today.getDay() + 6) % 7);
  const thursday = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + shift);
  const year = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * 24 * 60 * 60 * 1000)) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

export const MEALS = [
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Middag" },
] as const;

export type SlotId = `${(typeof DAYS)[number]["id"]}-${(typeof MEALS)[number]["id"]}`;

/** Every slot of the week, Monday's lunch first. */
export const SLOTS: SlotId[] = DAYS.flatMap((day) => MEALS.map((meal) => `${day.id}-${meal.id}` as SlotId));

/** What a lunchbox of a basket recipe cost, without what was at home. */
export interface LunchboxPrice {
  kronor: number;
  /** Every row had a price (demo mode). With real data only the offers have one, so the price is theirs: "≈". */
  exact: boolean;
}

export interface PlanItem {
  recipeId: string;
  /** How many lunchboxes to cook. */
  portions: number;
}

export interface Plan {
  items: PlanItem[];
  /** The recipe each slot eats, by slot. */
  slots: Partial<Record<SlotId, string>>;
  /** The shopping list rows ticked off, in the cart, by key. */
  checked: string[];
  /** The shopping list rows already at home, by key: not bought, so not counted in the week's cost. */
  home: string[];
  /**
   * Each basket recipe as it was when it went into the basket, by id: the Laga view cooks from it without the
   * network, also once the week's offers have moved on.
   */
  recipes: Record<string, Recipe>;
  /** The basket recipes cooked, by id: Laga shows them no more. For good, as the visitor confirmed it there. */
  cooked: string[];
  /**
   * What a lunchbox of each basket recipe cost, by id, saved when the shopping list was all done: Laga shows it
   * without the network, also once the week's offers have moved on.
   */
  prices: Record<string, LunchboxPrice>;
  /**
   * Whether the klart view's "Hur gick handlingen?" has been answered or skipped for this basket. It is asked
   * once a shopping trip: the basket emptied and filled again is a new trip, and asks again; a changed count
   * isn't.
   */
  rated: boolean;
}

export const EMPTY_PLAN: Plan = {
  items: [],
  slots: {},
  checked: [],
  home: [],
  recipes: {},
  cooked: [],
  prices: {},
  rated: false,
};

/** The most lunchboxes of one recipe; a hundred is past any week. */
export const MAX_PORTIONS = 99;

export function portionsOf(plan: Plan, recipeId: string): number {
  return plan.items.find((item) => item.recipeId === recipeId)?.portions ?? 0;
}

export function totalPortions(plan: Plan): number {
  return plan.items.reduce((sum, item) => sum + item.portions, 0);
}

/** How many of the recipe's lunchboxes are on a day. */
export function placed(plan: Plan, recipeId: string): number {
  return SLOTS.filter((slot) => plan.slots[slot] === recipeId).length;
}

/** How many of the recipe's lunchboxes are not on a day yet. */
export function remaining(plan: Plan, recipeId: string): number {
  return portionsOf(plan, recipeId) - placed(plan, recipeId);
}

/**
 * The recipe with this many lunchboxes, added when new and removed at 0. With fewer lunchboxes than days it
 * is on, the last days lose it. Given the recipe, its snapshot is saved (or refreshed); without, the one
 * there is kept. The first recipe in an empty basket starts a new shopping trip, so it isn't rated yet.
 */
export function setPortions(plan: Plan, recipeId: string, portions: number, recipe?: Recipe): Plan {
  const count = Math.min(MAX_PORTIONS, Math.max(0, Math.round(portions)));
  if (count === 0) return removeItem(plan, recipeId);

  const exists = plan.items.some((item) => item.recipeId === recipeId);
  const items = exists
    ? plan.items.map((item) => (item.recipeId === recipeId ? { ...item, portions: count } : item))
    : [...plan.items, { recipeId, portions: count }];
  const recipes = recipe ? { ...plan.recipes, [recipeId]: recipe } : plan.recipes;
  const rated = plan.items.length > 0 && plan.rated;
  return { ...plan, items, slots: keepPlaced(plan.slots, recipeId, count), recipes, rated };
}

/**
 * "Hur gick handlingen?" answered or skipped for this trip. Emptying the basket keeps it, so "Ångra" on its last
 * recipe doesn't ask again; the next recipe in the empty basket does (`setPortions`).
 */
export function markRated(plan: Plan): Plan {
  return plan.rated ? plan : { ...plan, rated: true };
}

export function removeItem(plan: Plan, recipeId: string): Plan {
  return {
    ...plan,
    items: plan.items.filter((item) => item.recipeId !== recipeId),
    slots: keepPlaced(plan.slots, recipeId, 0),
    recipes: without(plan.recipes, recipeId),
    cooked: plan.cooked.filter((id) => id !== recipeId),
    prices: without(plan.prices, recipeId),
  };
}

/** The recipe cooked: Laga shows it no more. Nothing else changes: the basket, the week and the list keep it. */
export function markCooked(plan: Plan, recipeId: string): Plan {
  if (plan.cooked.includes(recipeId)) return plan;
  return { ...plan, cooked: [...plan.cooked, recipeId] };
}

/**
 * The prices of the basket's lunchboxes saved, over those saved before. A recipe without a new price keeps its
 * old one; one out of the basket gets none. The same plan when nothing changes, so nothing is stored again.
 */
export function savePrices(plan: Plan, prices: Record<string, LunchboxPrice>): Plan {
  const next = Object.fromEntries(
    Object.entries({ ...plan.prices, ...prices }).filter(([id]) => plan.items.some((item) => item.recipeId === id)),
  );
  return JSON.stringify(next) === JSON.stringify(plan.prices) ? plan : { ...plan, prices: next };
}

/** The slot eats the recipe, or nothing for null. A recipe with no lunchbox left can't take another slot. */
export function assignSlot(plan: Plan, slot: SlotId, recipeId: string | null): Plan {
  const slots = { ...plan.slots };
  if (recipeId === null) {
    delete slots[slot];
    return { ...plan, slots };
  }
  if (plan.slots[slot] !== recipeId && remaining(plan, recipeId) <= 0) return plan;
  slots[slot] = recipeId;
  return { ...plan, slots };
}

/**
 * Every empty slot, in order, gets the next recipe in turn that has lunchboxes left, so the week varies:
 * soup for lunch, pasta for dinner, rather than a week of soup first.
 */
export function fillWeek(plan: Plan): Plan {
  let next = plan;
  let turn = 0;
  for (const slot of SLOTS) {
    if (next.slots[slot]) continue;
    const left = next.items.filter((candidate) => remaining(next, candidate.recipeId) > 0);
    if (left.length === 0) break;
    next = assignSlot(next, slot, left[turn % left.length].recipeId);
    turn++;
  }
  return next;
}

/**
 * The row ticked off (in the cart) or back on the list. A row in the cart isn't at home, so ticking it takes
 * it off "Hemma". Ticking a ticked row again changes nothing.
 */
export function setChecked(plan: Plan, key: string, checked: boolean): Plan {
  if (plan.checked.includes(key) === checked) return plan;
  return {
    ...plan,
    checked: toggled(plan.checked, key, checked),
    home: checked ? toggled(plan.home, key, false) : plan.home,
  };
}

/** The row already at home, or back on the list: the other way to be done with a row, so it leaves the cart. */
export function setHome(plan: Plan, key: string, home: boolean): Plan {
  if (plan.home.includes(key) === home) return plan;
  return {
    ...plan,
    home: toggled(plan.home, key, home),
    checked: home ? toggled(plan.checked, key, false) : plan.checked,
  };
}

/** Where a shopping list row is: still to buy on the list, in the cart ("I korgen"), or at home already ("Hemma"). */
export type Side = "list" | "bought" | "home";

/**
 * The rows all moved to one side: "Alla tillbaka till listan" under I korgen or Hemma, and the undo that puts
 * them back. A row already there stays as it is.
 */
export function placeRows(plan: Plan, keys: readonly string[], side: Side): Plan {
  return keys.reduce((next, key) => placeRow(next, key, side), plan);
}

function placeRow(plan: Plan, key: string, side: Side): Plan {
  if (side === "bought") return setChecked(plan, key, true);
  if (side === "home") return setHome(plan, key, true);
  return setHome(setChecked(plan, key, false), key, false);
}

function toggled(keys: string[], key: string, on: boolean): string[] {
  if (keys.includes(key) === on) return keys;
  return on ? [...keys, key] : keys.filter((other) => other !== key);
}

/** A stored plan, or the empty plan for anything else (an old shape, a hand-edited value). */
export function parsePlan(raw: string | null): Plan {
  if (!raw) return EMPTY_PLAN;
  try {
    const value = JSON.parse(raw) as Partial<Plan>;
    const items = Array.isArray(value.items)
      ? value.items.filter(
          (item): item is PlanItem =>
            typeof item?.recipeId === "string" && Number.isInteger(item.portions) && item.portions > 0,
        )
      : [];
    const slots = Object.fromEntries(
      Object.entries(value.slots ?? {}).filter(
        ([slot, recipeId]) => SLOTS.includes(slot as SlotId) && items.some((item) => item.recipeId === recipeId),
      ),
    ) as Plan["slots"];
    const checked = keys(value.checked);
    // Plans stored before "Hemma" have none at home. A row can't be both: the cart wins.
    const home = keys(value.home).filter((key) => !checked.includes(key));
    const inBasket = (id: string) => items.some((item) => item.recipeId === id);
    return {
      items,
      slots,
      checked,
      home,
      recipes: parseRecipes(value.recipes, items),
      // Plans stored before Laga hid what was cooked, or saved prices, have neither.
      cooked: keys(value.cooked).filter(inBasket),
      prices: parsePrices(value.prices, inBasket),
      // Plans stored before the rating was asked once a trip read as not rated: asked once more.
      rated: value.rated === true,
    };
  } catch {
    return EMPTY_PLAN;
  }
}

/**
 * The snapshots of the basket's recipes that look like recipes. A plan stored before snapshots has none, and
 * reads as `{}`.
 */
function parseRecipes(value: unknown, items: readonly PlanItem[]): Plan["recipes"] {
  if (typeof value !== "object" || value === null) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([id, recipe]) => items.some((item) => item.recipeId === id) && isRecipe(recipe) && recipe.id === id,
    ),
  );
}

/** The saved prices that look like prices, of recipes in the basket. */
function parsePrices(value: unknown, inBasket: (id: string) => boolean): Plan["prices"] {
  if (typeof value !== "object" || value === null) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, price]) => inBasket(id) && isPrice(price)));
}

function isPrice(value: unknown): value is LunchboxPrice {
  const price = value as Partial<LunchboxPrice> | null;
  return (
    typeof price?.kronor === "number" && Number.isFinite(price.kronor) && price.kronor >= 0 && typeof price.exact === "boolean"
  );
}

/** Enough of a recipe to cook from: the views read nothing else unchecked. */
function isRecipe(value: unknown): value is Recipe {
  const recipe = value as Partial<Recipe> | null;
  return (
    typeof recipe?.id === "string" &&
    typeof recipe.title === "string" &&
    typeof recipe.minutes === "object" &&
    recipe.minutes !== null &&
    Array.isArray(recipe.matchedIngredients) &&
    Array.isArray(recipe.missingIngredients) &&
    Array.isArray(recipe.ingredients) &&
    Array.isArray(recipe.steps) &&
    Array.isArray(recipe.notes)
  );
}

function without<T>(byId: Record<string, T>, recipeId: string): Record<string, T> {
  return Object.fromEntries(Object.entries(byId).filter(([id]) => id !== recipeId));
}

function keys(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((key): key is string => typeof key === "string") : [];
}

/** The slots that eat the recipe, the first `count` of them kept. */
function keepPlaced(slots: Plan["slots"], recipeId: string, count: number): Plan["slots"] {
  let kept = 0;
  const next: Plan["slots"] = {};
  for (const slot of SLOTS) {
    const eats = slots[slot];
    if (!eats) continue;
    if (eats !== recipeId) next[slot] = eats;
    else if (kept < count) {
      next[slot] = eats;
      kept++;
    }
  }
  return next;
}
