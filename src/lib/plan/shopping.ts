import { categoryRank, packSize, type Pantry } from "@/lib/offers/ingredients";
import type { OfferRow } from "@/lib/offers/types";
import type { IngredientLine, Recipe } from "@/lib/recipes/client";
import { parseQuantity, servingsCount, toBaseUnit } from "@/lib/recipes/quantity";
import type { Plan } from "./plan";

/** One thing to buy for the week, however many recipes it goes into. */
export interface ShoppingRow {
  /** Stable across visits, so a tick stays on the row: the product's id, the offer's, or the food's name. */
  key: string;
  label: string;
  brand: string | null;
  /** The store's top category, which the list is grouped by. */
  category: string;
  /** Packs to buy; null when the need or the pack size is unknown. */
  packs: number | null;
  /** The size of one pack ("500 g"), when known. */
  pack: string | null;
  /** What the week's recipes use ("1 750 g", or "1 st + 2 dl" when the units don't add up). */
  need: string;
  /** What is left of the packs after the week ("250 g"). */
  leftover: string | null;
  /** What one pack costs, with the offer when there is one. */
  price: number | null;
  usualPrice: number | null;
  /** The offer's last day, as `OfferRow.offer_valid_until`. */
  until: string | null;
  usedIn: string[];
}

export interface ShoppingGroup {
  category: string;
  rows: ShoppingRow[];
}

export interface WeekTotals {
  /** What the packs cost, with the week's offers. */
  cost: number;
  /** What they would cost without them. */
  usual: number;
  saved: number;
  /** Every row has a price, as in demo mode. With real data only the offers do, so the totals are theirs. */
  exact: boolean;
}

/** Rows without a known category: real lines that nothing on offer covers. */
const OTHER = "Övrigt";

interface Need {
  key: string;
  label: string;
  brand: string | null;
  category: string;
  /** Amounts in base units, by unit. */
  amounts: Map<string, number>;
  pack: { amount: number; unit: string } | null;
  price: number | null;
  usualPrice: number | null;
  until: string | null;
  usedIn: Set<string>;
}

/**
 * What to buy for the plan's lunchboxes, grouped by category, staples of a lunchbox first. Lines of the same
 * product (or offer, or food) add up across recipes, so one pack of kycklingfilé can serve two recipes.
 * Kitchen staples and optional lines are left out, and so are recipes no longer in the week.
 */
export function shoppingList(plan: Plan, recipes: readonly Recipe[], pantry: Pantry): ShoppingGroup[] {
  const needs = new Map<string, Need>();
  for (const item of plan.items) {
    const recipe = recipes.find((candidate) => candidate.id === item.recipeId);
    if (!recipe) continue;
    const factor = item.portions / (servingsCount(recipe.servings) ?? 1);
    for (const line of recipe.ingredients) {
      if (line.optional || line.product?.staple) continue;
      addNeed(needs, line, factor, recipe.title, pantry);
    }
  }

  const groups = new Map<string, ShoppingRow[]>();
  for (const need of needs.values()) {
    const rows = groups.get(need.category) ?? [];
    rows.push(toRow(need));
    groups.set(need.category, rows);
  }
  return [...groups]
    .map(([category, rows]) => ({ category, rows }))
    .sort((a, b) => rankOf(a.category) - rankOf(b.category));
}

/** Where a row is shown while it animates out: the list it is leaving. */
export type Leaving = ReadonlyMap<string, "list" | "bought">;

export interface ArrangedList {
  /** The rows still to buy, by category; a category with none left is gone. */
  open: ShoppingGroup[];
  /** The rows bought ("Handlat"), in the list's order. */
  bought: ShoppingRow[];
  /** How many rows are bought, counted the moment they are ticked. */
  done: number;
  total: number;
}

/**
 * The list split into what is left to buy and what is bought. A row on its way out stays in the list it is
 * leaving until its animation ends, so it can slide away from where it was.
 */
export function arrangeList(
  groups: readonly ShoppingGroup[],
  checked: readonly string[],
  leaving: Leaving = new Map(),
): ArrangedList {
  const ticked = new Set(checked);
  const inBought = (row: ShoppingRow) => leaving.get(row.key) === "bought" || (ticked.has(row.key) && !leaving.has(row.key));
  const inOpen = (row: ShoppingRow) => leaving.get(row.key) === "list" || (!ticked.has(row.key) && !leaving.has(row.key));

  const rows = groups.flatMap((group) => group.rows);
  return {
    open: groups
      .map((group) => ({ ...group, rows: group.rows.filter(inOpen) }))
      .filter((group) => group.rows.length > 0),
    bought: rows.filter(inBought),
    done: rows.filter((row) => ticked.has(row.key)).length,
    total: rows.length,
  };
}

export function weekTotals(groups: readonly ShoppingGroup[]): WeekTotals {
  const rows = groups.flatMap((group) => group.rows);
  const priced = rows.filter((row) => row.price !== null);
  const cost = priced.reduce((sum, row) => sum + (row.packs ?? 1) * row.price!, 0);
  const usual = priced.reduce((sum, row) => sum + (row.packs ?? 1) * (row.usualPrice ?? row.price!), 0);
  return { cost, usual, saved: usual - cost, exact: rows.length > 0 && priced.length === rows.length };
}

function rankOf(category: string): number {
  return category === OTHER ? Number.MAX_SAFE_INTEGER : categoryRank(category);
}

function addNeed(needs: Map<string, Need>, line: IngredientLine, factor: number, title: string, pantry: Pantry) {
  const found = describe(line, pantry);
  const need = needs.get(found.key) ?? { ...found, amounts: new Map(), usedIn: new Set<string>() };
  need.usedIn.add(title);
  if (found.amount) {
    const { amount, unit } = found.amount;
    need.amounts.set(unit, (need.amounts.get(unit) ?? 0) + amount * factor);
  }
  needs.set(found.key, need);
}

type Described = Omit<Need, "amounts" | "usedIn"> & { amount: { amount: number; unit: string } | null };

/** Which product the line is bought as, and how much of it the recipe's own servings use. */
function describe(line: IngredientLine, pantry: Pantry): Described {
  const quantity = parseQuantity(line.text);
  const amount = quantity && toBaseUnit(quantity);

  if (line.product) {
    const { product } = line;
    return {
      key: `product:${product.id}`,
      label: product.name,
      brand: product.brand,
      category: topCategory(product.category),
      amount: { amount: product.amount, unit: product.pack.unit },
      pack: product.pack,
      price: product.offerPrice ?? product.price,
      usualPrice: product.price,
      until: product.offerUntil,
    };
  }

  const offer = cheapest(line.onSale.flatMap((name) => pantry.get(name) ?? []));
  if (offer) {
    return {
      key: `offer:${offer.chain}:${offer.product_id}`,
      label: offer.name,
      brand: offer.brand,
      category: topCategory(offer.category),
      amount,
      pack: packSize(offer.name),
      price: offer.offer_price ?? offer.price,
      usualPrice: offer.price,
      until: offer.offer_valid_until,
    };
  }

  const name = foodName(quantity?.rest ?? line.text);
  return {
    key: `food:${name}`,
    label: name,
    brand: null,
    category: OTHER,
    amount,
    pack: null,
    price: null,
    usualPrice: null,
    until: null,
  };
}

function toRow(need: Need): ShoppingRow {
  const total = need.pack ? need.amounts.get(need.pack.unit) : undefined;
  const packs = need.pack && total !== undefined ? Math.max(1, Math.ceil(total / need.pack.amount - 1e-9)) : null;
  const left = packs !== null && need.pack && total !== undefined ? packs * need.pack.amount - total : 0;
  return {
    key: need.key,
    label: need.label,
    brand: need.brand,
    category: need.category,
    // Without a known pack size the row shows what the week needs instead; the totals count one pack.
    packs,
    // "Citron 1 st" says nothing a count of lemons doesn't.
    pack: need.pack && !(need.pack.unit === "st" && need.pack.amount === 1) ? amountText(need.pack.amount, need.pack.unit) : null,
    need: [...need.amounts].map(([unit, amount]) => amountText(amount, unit)).join(" + "),
    leftover: need.pack && left >= minimumLeft(need.pack.unit) ? amountText(left, need.pack.unit) : null,
    price: need.price,
    usualPrice: need.usualPrice,
    until: need.until,
    usedIn: [...need.usedIn],
  };
}

/** A crumb of a pack isn't worth a line: under 10 g or ml, or half a piece. */
function minimumLeft(unit: string): number {
  return unit === "st" ? 0.5 : 10;
}

function amountText(amount: number, unit: string): string {
  const rounded = unit === "g" || unit === "ml" ? Math.round(amount) : Math.round(amount * 2) / 2;
  return `${rounded.toLocaleString("sv-SE", { maximumFractionDigits: 1 })} ${unit}`;
}

function cheapest(offers: readonly OfferRow[]): OfferRow | undefined {
  return [...offers].sort((a, b) => (a.offer_price ?? a.price ?? Infinity) - (b.offer_price ?? b.price ?? Infinity))[0];
}

function topCategory(category: string | null): string {
  return (category ?? "").split(">")[0].trim() || OTHER;
}

/** "röda linser, sköljda (à 500 g)" → "röda linser". */
function foodName(text: string): string {
  return text.split(/[,(]/)[0].trim().toLocaleLowerCase("sv-SE");
}

/** How a recipe line is bought, as `shoppingList` counts it: its row's key, the pack and its price. */
export interface LineUse {
  key: string;
  pack: { amount: number; unit: string } | null;
  price: number | null;
  /** What the recipe's own servings use, in base units; null when the line states no amount. */
  amount: { amount: number; unit: string } | null;
}

/** The line as the shopping list buys it, or null for a line it leaves out (optional, a kitchen staple). */
export function lineUse(line: IngredientLine, pantry: Pantry): LineUse | null {
  if (line.optional || line.product?.staple) return null;
  const { key, pack, price, amount } = describe(line, pantry);
  return { key, pack, price, amount };
}
