import { categoryRank, packSize, type Pantry } from "@/lib/offers/ingredients";
import { isMemberOffer, memberPriceName, publicPrice } from "@/lib/offers/member";
import { multiBuy, type MultiBuy } from "@/lib/offers/multibuy";
import { MAX_EXTRA_STORES, worthIt, type Neighbour } from "@/lib/offers/nearby";
import type { OfferRow } from "@/lib/offers/types";
import type { IngredientLine, LineProduct, Recipe } from "@/lib/recipes/client";
import { parseQuantity, servingsCount, toBaseUnit } from "@/lib/recipes/quantity";
import { distanceText, nameWithoutCity, type NearbyStore } from "@/lib/stores/nearby";
import { storeKey } from "@/lib/stores/types";
import type { Plan, Side } from "./plan";

export type { Side } from "./plan";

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
  /** What one pack costs bought alone: with the offer, unless the offer is a multi-buy; at an extra store, there. */
  price: number | null;
  usualPrice: number | null;
  /** The multi-buy, and how the row buys it. */
  offer: RowOffer | null;
  /** What the row's packs cost as bought, offers and multi-buys counted; null without a price. */
  cost: number | null;
  /** What the packs the week needs would cost without the offers, at the chosen store. */
  usualCost: number | null;
  /** The offer's last day, as `OfferRow.offer_valid_until`. */
  until: string | null;
  /** The price only members pay ("Stammispris"), shown beside the row; `price` and the cost are everyone's. */
  member: MemberPrice | null;
  usedIn: string[];
}

export interface MemberPrice {
  price: number;
  /** What the chain calls it: "Stammispris". */
  name: string;
}

/**
 * How a row buys its multi-buy. "deal": the week needs the bundle (and any packs past it at the usual price).
 * "bundle": the whole bundle costs less than the few packs the week needs. "usual": too few for the bundle
 * to pay, so the usual price. "unpriced": the bundle is the only price known, so the row buys it.
 */
export type Deal = "deal" | "bundle" | "usual" | "unpriced";

export interface RowOffer extends MultiBuy {
  deal: Deal;
  /** The packs the week needs, before rounding up to the bundle; null when unknown (counted as one). */
  need: number | null;
}

export interface ShoppingGroup {
  /** The store's top category; for an extra store's rows, where: "Hos Hörnboden Kungsholmen · 1,5 km". */
  category: string;
  rows: ShoppingRow[];
  /** The extra store near the chosen one that the rows are bought at, since they cost less there. */
  at?: NearbyStore;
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
  offer: MultiBuy | null;
  until: string | null;
  member: MemberPrice | null;
  usedIn: Set<string>;
  /** The product at each extra store that sells it, by store key. */
  elsewhere: Map<string, LineProduct>;
}

/** What a row's packs are bought at: one store's prices for it. */
type Pricing = Pick<Need, "price" | "usualPrice" | "offer" | "until" | "member">;

/**
 * What to buy for the plan's lunchboxes, grouped by category, staples of a lunchbox first. Lines of the same
 * product (or offer, or food) add up across recipes, so one pack of kycklingfilé can serve two recipes.
 * Kitchen staples and optional lines are left out, and so are recipes no longer in the week.
 *
 * With extra stores near the chosen one ("Handla där också", at most two), a row that costs 5 kr and 10 % less
 * at one of them, all its packs counted, is bought at the one that saves the most on it: it moves to that
 * store's group, after the categories, at that store's prices. Its usual cost stays the chosen store's, so
 * what the detour saves counts in what the week saves.
 */
export function shoppingList(
  plan: Plan,
  recipes: readonly Recipe[],
  pantry: Pantry,
  extra: readonly Neighbour[] = [],
): ShoppingGroup[] {
  const stores = extra.slice(0, MAX_EXTRA_STORES);
  const needs = new Map<string, Need>();
  for (const item of plan.items) {
    const recipe = recipes.find((candidate) => candidate.id === item.recipeId);
    if (!recipe) continue;
    const factor = item.portions / (servingsCount(recipe.servings) ?? 1);
    recipe.ingredients.forEach((line, index) => {
      if (line.optional || line.product?.staple) return;
      const need = addNeed(needs, line, factor, recipe.title, pantry);
      for (const neighbour of stores) {
        noteElsewhere(need, line, neighbour, neighbour.recipes.get(recipe.id)?.ingredients[index]);
      }
    });
  }

  const groups = new Map<string, ShoppingRow[]>();
  const away = new Map(stores.map((neighbour) => [storeKey(neighbour.store), [] as ShoppingRow[]]));
  for (const need of needs.values()) {
    const { row, at } = cheapestRow(need, stores);
    if (at) {
      away.get(at)!.push(row);
      continue;
    }
    groups.set(need.category, [...(groups.get(need.category) ?? []), row]);
  }
  const here = [...groups]
    .map(([category, rows]) => ({ category, rows }))
    .sort((a, b) => rankOf(a.category) - rankOf(b.category));
  const there = stores.flatMap(({ store, distanceKm }) => {
    const rows = away.get(storeKey(store))!.sort((a, b) => rankOf(a.category) - rankOf(b.category));
    if (rows.length === 0) return [];
    return [{ category: `Hos ${nameWithoutCity(store)} · ${distanceText(distanceKm)}`, rows, at: { store, distanceKm } }];
  });
  return [...here, ...there];
}

/** Notes the same product at the extra store, from the same line of the recipe priced there. */
function noteElsewhere(need: Need, line: IngredientLine, neighbour: Neighbour, there: IngredientLine | undefined) {
  const key = storeKey(neighbour.store);
  const product = there?.product;
  if (!line.product || !product || product.id !== line.product.id || need.elsewhere.has(key)) return;
  need.elsewhere.set(key, product);
}

/**
 * The row as bought at the chosen store, or at the extra store that saves the most on it where that is worth
 * it (`worthIt`, the recipe's own rule for a line, on the row's whole cost), with that store's key.
 */
function cheapestRow(need: Need, stores: readonly Neighbour[]): { row: ShoppingRow; at: string | null } {
  const here = toRow(need, need);
  let best: { row: ShoppingRow; at: string | null } = { row: here, at: null };
  if (here.cost === null) return best;
  for (const { store } of stores) {
    const product = need.elsewhere.get(storeKey(store));
    if (!product) continue;
    const there = toRow(need, productPricing(product));
    if (there.cost === null || !worthIt(here.cost - there.cost, here.cost) || there.cost >= best.row.cost!) continue;
    best = { row: { ...there, usualCost: here.usualCost }, at: storeKey(store) };
  }
  return best;
}

/** Where a row is shown while it animates out: the side it is leaving. */
export type Leaving = ReadonlyMap<string, Side>;

export interface ArrangedList {
  /** The rows still to buy, by category; a category with none left is gone. */
  open: ShoppingGroup[];
  /** The rows in the cart ("I korgen"), in the list's order. */
  bought: ShoppingRow[];
  /** The rows already at home ("Hemma"), in the list's order. */
  home: ShoppingRow[];
  /** How many rows are in the cart or at home, counted the moment they are moved. */
  done: number;
  total: number;
}

/**
 * The list split into what is left to buy, what is in the cart and what is at home. A row on its way out
 * stays where it is leaving until its animation ends, so it can slide away from where it was.
 */
export function arrangeList(
  groups: readonly ShoppingGroup[],
  plan: Pick<Plan, "checked" | "home">,
  leaving: Leaving = new Map(),
): ArrangedList {
  const sideOf = sides(plan);
  const shownIn = (side: Side) => (row: ShoppingRow) => (leaving.get(row.key) ?? sideOf(row.key)) === side;

  const rows = groups.flatMap((group) => group.rows);
  return {
    open: groups
      .map((group) => ({ ...group, rows: group.rows.filter(shownIn("list")) }))
      .filter((group) => group.rows.length > 0),
    bought: rows.filter(shownIn("bought")),
    home: rows.filter(shownIn("home")),
    done: rows.filter((row) => sideOf(row.key) !== "list").length,
    total: rows.length,
  };
}

/** Which side the plan puts each row on. */
export function sides(plan: Pick<Plan, "checked" | "home">): (key: string) => Side {
  const bought = new Set(plan.checked);
  const home = new Set(plan.home);
  return (key) => (bought.has(key) ? "bought" : home.has(key) ? "home" : "list");
}

/** What the week costs, leaving out what is at home already. */
export function weekTotals(groups: readonly ShoppingGroup[], home: readonly string[] = []): WeekTotals {
  const all = groups.flatMap((group) => group.rows);
  const atHome = new Set(home);
  const priced = all.filter((row) => row.cost !== null && !atHome.has(row.key));
  const cost = priced.reduce((sum, row) => sum + row.cost!, 0);
  const usual = priced.reduce((sum, row) => sum + (row.usualCost ?? row.cost!), 0);
  // Whether the totals are exact is the data's, not the ticks': a week all at home is still demo data.
  const exact = all.length > 0 && all.every((row) => row.cost !== null);
  return { cost, usual, saved: usual - cost, exact };
}

export interface Purchase {
  /** The packs to buy: more than needed when the whole bundle is cheaper; null when unknown. */
  packs: number | null;
  cost: number | null;
  usualCost: number | null;
  /** How a multi-buy is bought; null without one. */
  deal: Deal | null;
}

/**
 * How `packs` packs are bought at a pack price, the usual price and a multi-buy. N for X with k packs needed
 * and the usual price u: every whole bundle at X, the rest at u, unless one more bundle costs less than the
 * rest (k < N: X against k·u). A multi-buy never saves anything the week doesn't reach. With u unknown, the
 * bundle is the only price, so it is bought. Without a known count the week counts one pack.
 */
export function purchase(
  packs: number | null,
  price: number | null,
  usualPrice: number | null,
  offer: MultiBuy | null,
): Purchase {
  const need = packs ?? 1;
  if (!offer) {
    if (price === null) return { packs, cost: null, usualCost: null, deal: null };
    return { packs, cost: need * price, usualCost: need * (usualPrice ?? price), deal: null };
  }

  const usual = usualPrice ?? price;
  const { count, total } = offer;
  if (usual === null) {
    const bundles = Math.ceil(need / count);
    const cost = bundles * total;
    return { packs: bundles * count, cost, usualCost: cost, deal: need % count === 0 ? "deal" : "unpriced" };
  }

  const usualCost = need * usual;
  // A bundle that costs as much as its packs one by one is no offer.
  if (total >= count * usual) return { packs, cost: usualCost, usualCost, deal: "usual" };
  const bundles = Math.floor(need / count);
  const rest = need % count;
  if (rest > 0 && total < rest * usual) {
    return { packs: (bundles + 1) * count, cost: (bundles + 1) * total, usualCost, deal: "bundle" };
  }
  return { packs, cost: bundles * total + rest * usual, usualCost, deal: bundles > 0 ? "deal" : "usual" };
}

function rankOf(category: string): number {
  return category === OTHER ? Number.MAX_SAFE_INTEGER : categoryRank(category);
}

function addNeed(needs: Map<string, Need>, line: IngredientLine, factor: number, title: string, pantry: Pantry): Need {
  const found = describe(line, pantry);
  const need = needs.get(found.key) ?? { ...found, amounts: new Map(), usedIn: new Set<string>(), elsewhere: new Map() };
  need.usedIn.add(title);
  if (found.amount) {
    const { amount, unit } = found.amount;
    need.amounts.set(unit, (need.amounts.get(unit) ?? 0) + amount * factor);
  }
  needs.set(found.key, need);
  return need;
}

type Described = Omit<Need, "amounts" | "usedIn" | "elsewhere"> & { amount: { amount: number; unit: string } | null };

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
      ...productPricing(product),
    };
  }

  const found = cheapest(line.onSale.flatMap((name) => pantry.get(name) ?? []));
  if (found) {
    return {
      key: `offer:${found.chain}:${found.product_id}`,
      label: found.name,
      brand: found.brand,
      category: topCategory(found.category),
      amount,
      pack: packSize(found.name),
      ...offerPricing(found),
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
    offer: null,
    until: null,
    member: null,
  };
}

/**
 * An offer's prices. A members-only campaign is bought at the usual price, as the app doesn't know whether the
 * visitor is a member: the row shows the member price beside it, and the week's cost and savings leave it out.
 */
function offerPricing(found: OfferRow): Pricing {
  if (isMemberOffer(found)) {
    const member = { price: found.offer_price!, name: memberPriceName(found.chain) };
    return { price: found.price, usualPrice: found.price, offer: null, until: found.offer_valid_until, member };
  }
  const offer = multiBuy(found);
  return {
    price: offer ? found.price : publicPrice(found),
    usualPrice: found.price,
    offer,
    until: found.offer_valid_until,
    member: null,
  };
}

/** A product's prices at its store. */
function productPricing(product: LineProduct): Pricing {
  const offer = product.multiBuy ?? null;
  return {
    // A multi-buy's offer price only holds for the bundle: one pack alone costs the usual price.
    price: offer ? product.price : (product.offerPrice ?? product.price),
    usualPrice: product.price,
    offer,
    until: product.offerUntil,
    member: null,
  };
}

/** The row for what the week needs, bought at `pricing`: the chosen store's, or an extra store's. */
function toRow(need: Need, pricing: Pricing): ShoppingRow {
  const total = need.pack ? need.amounts.get(need.pack.unit) : undefined;
  const needed = need.pack && total !== undefined ? Math.max(1, Math.ceil(total / need.pack.amount - 1e-9)) : null;
  const bought = purchase(needed, pricing.price, pricing.usualPrice, pricing.offer);
  const left = bought.packs !== null && need.pack && total !== undefined ? bought.packs * need.pack.amount - total : 0;
  return {
    key: need.key,
    label: need.label,
    brand: need.brand,
    category: need.category,
    // Without a known pack size the row shows what the week needs instead; the totals count one pack.
    packs: bought.packs,
    // "Citron 1 st" says nothing a count of lemons doesn't.
    pack: need.pack && !(need.pack.unit === "st" && need.pack.amount === 1) ? amountText(need.pack.amount, need.pack.unit) : null,
    need: [...need.amounts].map(([unit, amount]) => amountText(amount, unit)).join(" + "),
    leftover: need.pack && left >= minimumLeft(need.pack.unit) ? amountText(left, need.pack.unit) : null,
    price: pricing.price,
    usualPrice: pricing.usualPrice,
    offer: pricing.offer && bought.deal && { ...pricing.offer, deal: bought.deal, need: needed },
    cost: bought.cost,
    usualCost: bought.usualCost,
    until: pricing.until,
    member: pricing.member,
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

/**
 * The offer that costs the least per item for everyone: a multi-buy's when buying the bundle, its price alone
 * untrusted, and a members-only campaign at the usual price.
 */
function cheapest(offers: readonly OfferRow[]): OfferRow | undefined {
  return [...offers].sort((a, b) => unitPrice(a) - unitPrice(b))[0];
}

function unitPrice(offer: OfferRow): number {
  const multi = isMemberOffer(offer) ? null : multiBuy(offer);
  return multi ? multi.total / multi.count : (publicPrice(offer) ?? Infinity);
}

function topCategory(category: string | null): string {
  return (category ?? "").split(">")[0].trim() || OTHER;
}

/** "röda linser, sköljda (à 500 g)" → "röda linser". */
function foodName(text: string): string {
  return text.split(/[,(]/)[0].trim().toLocaleLowerCase("sv-SE");
}

/** How a recipe line is bought, as `shoppingList` counts it: its row's key, the pack and its prices. */
export interface LineUse {
  key: string;
  pack: { amount: number; unit: string } | null;
  price: number | null;
  usualPrice: number | null;
  offer: MultiBuy | null;
  /** What the recipe's own servings use, in base units; null when the line states no amount. */
  amount: { amount: number; unit: string } | null;
}

/** The line as the shopping list buys it, or null for a line it leaves out (optional, a kitchen staple). */
export function lineUse(line: IngredientLine, pantry: Pantry): LineUse | null {
  if (line.optional || line.product?.staple) return null;
  const { key, pack, price, usualPrice, offer, amount } = describe(line, pantry);
  return { key, pack, price, usualPrice, offer, amount };
}
