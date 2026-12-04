import { cleanProductName } from "@/lib/offers/ingredients";
import { multiBuy } from "@/lib/offers/multibuy";
import type { OfferRow } from "@/lib/offers/types";
import { purchase } from "@/lib/plan/shopping";
import type { IngredientLine, LineProduct, Recipe } from "@/lib/recipes/client";
import { byOfferShare } from "@/lib/recipes/onSale";
import type { Week } from "@/lib/week";
import type { DemoData, DemoPrice, DemoProduct, DemoRecipe } from "./data";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Staples a kitchen is taken to have, as Tiny Plates does (salt, pepper, oil, flour): counted in the price,
 * but not listed among what to buy.
 */
const STAPLES = new Set(["salt", "svartpeppar", "olivolja", "rapsolja", "vetemjol"]);

/**
 * A demo store's week, shaped like the real one: its offers as a pantry, and every demo recipe that uses at
 * least one of them, most of it on offer first. Each recipe carries its price per lunchbox at this store.
 */
export function demoWeek(data: DemoData, store: StoreRef, now: Date = new Date()): Week {
  const { products, offers } = priceList(data, store, now);
  const pantry = new Map<string, OfferRow[]>();
  for (const [id, offer] of offers) pantry.set(pantryName(products.get(id)!), [offer]);

  const recipes = byOfferShare(demoRecipes(data, store, now).filter((recipe) => recipe.matchedIngredients.length > 0));
  return { pantry, recipes };
}

/**
 * Every demo recipe priced at the store, also those without an offer there: a store near the chosen one is
 * compared line by line on the recipes of the chosen store's week, whatever is on offer where.
 */
export function demoRecipes(data: DemoData, store: StoreRef, now: Date = new Date()): Recipe[] {
  const { products, prices, offers } = priceList(data, store, now);
  return data.recipes.map((recipe) => toRecipe(recipe, products, prices, offers));
}

type StoreRef = { chain: string; store_id: string };

function priceList(data: DemoData, store: StoreRef, now: Date) {
  const prices = data.prices[`${store.chain}:${store.store_id}`] ?? {};
  const products = new Map(data.products.map((product) => [product.id, product]));
  return { prices, products, offers: offersAt(data, store, prices, now) };
}

function offersAt(
  data: DemoData,
  store: StoreRef,
  prices: Record<string, DemoPrice>,
  now: Date,
): Map<string, OfferRow> {
  const offers = new Map<string, OfferRow>();
  for (const product of data.products) {
    const price = prices[product.id];
    if (price?.offer_price === undefined) continue;
    offers.set(product.id, {
      chain: store.chain,
      store_id: store.store_id,
      product_id: product.id,
      name: product.name,
      brand: product.brand,
      category: product.category,
      price: price.price,
      offer_price: price.offer_price,
      offer_label: price.offer_label ?? null,
      offer_valid_until: lastDayOfOffer(now, price.offer_days_left ?? 1),
      multi_count: price.multi_count ?? null,
      multi_price: price.multi_price ?? null,
      member_price: null,
    });
  }
  return offers;
}

/** The end of the offer's last day, `daysLeft` days from today (today itself is day 1). */
function lastDayOfOffer(now: Date, daysLeft: number): string {
  const end = new Date(now.getTime() + (daysLeft - 1) * DAY_MS);
  end.setHours(23, 59, 59, 0);
  return end.toISOString();
}

function pantryName(product: DemoProduct): string {
  return cleanProductName(product.name);
}

function toRecipe(
  recipe: DemoRecipe,
  products: Map<string, DemoProduct>,
  prices: Record<string, DemoPrice>,
  offers: Map<string, OfferRow>,
): Recipe {
  const lineCosts = recipe.ingredients.map(({ product, amount }) =>
    lineCost(products.get(product), prices[product], amount, offers.get(product)),
  );
  const usualLines = recipe.ingredients.map(({ product, amount }) =>
    lineCost(products.get(product), prices[product], amount),
  );
  const ingredients: IngredientLine[] = recipe.ingredients.map(({ product, amount, text, group }) => ({
    text,
    group,
    note: null,
    optional: false,
    onSale: offers.has(product) ? [pantryName(products.get(product)!)] : [],
    product: lineProduct(products.get(product)!, prices[product], amount, offers.get(product)),
  }));
  const names = (onOffer: boolean) =>
    unique(
      recipe.ingredients
        .filter(({ product }) => offers.has(product) === onOffer && (onOffer || !STAPLES.has(product)))
        .map(({ product }) => products.get(product)!.name.toLocaleLowerCase("sv-SE")),
    );
  const total = lineCosts.reduce((sum, cost) => sum + cost, 0);

  return {
    id: recipe.id,
    title: recipe.title,
    url: "",
    source: null,
    description: recipe.description,
    servings: `${recipe.servings} portioner`,
    minutes: { prep: recipe.minutes.prep, cook: recipe.minutes.cook, total: recipe.minutes.prep + recipe.minutes.cook },
    rating: { value: recipe.rating.value, best: 5, count: recipe.rating.count },
    categories: recipe.categories,
    diets: recipe.diets,
    matchedIngredients: names(true),
    missingIngredients: names(false),
    ingredients,
    steps: recipe.steps.map((text) => ({ text, group: null })),
    notes: recipe.notes,
    cost: { perServing: total / recipe.servings, lines: lineCosts, usualLines },
  };
}

/** What the recipe's share of the pack costs at this store: at the offer's price with `offer`, else the usual. */
function lineCost(product: DemoProduct | undefined, price: DemoPrice | undefined, amount: number, offer?: OfferRow): number {
  if (!product || !price) return 0;
  const packs = amount / product.pack.amount;
  return packs * (offer ? offerPackPrice(price, Math.ceil(packs), offer) : price.price);
}

/**
 * One pack's price on offer for the packs the recipe alone needs, by the shopping list's rule (`purchase`): a
 * multi-buy counts only where the recipe reaches it, or where the whole bundle costs less; else the usual price.
 */
function offerPackPrice(price: DemoPrice, packs: number, offer: OfferRow): number {
  const offerPrice = price.offer_price ?? price.price;
  const bought = purchase(packs, offerPrice, price.price, multiBuy(offer));
  return bought.cost !== null && bought.packs ? bought.cost / bought.packs : offerPrice;
}

function lineProduct(product: DemoProduct, price: DemoPrice | undefined, amount: number, offer: OfferRow | undefined): LineProduct {
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    category: product.category,
    pack: product.pack,
    amount,
    price: price?.price ?? 0,
    offerPrice: offer?.offer_price ?? null,
    offerUntil: offer?.offer_valid_until ?? null,
    multiBuy: offer ? multiBuy(offer) : null,
    staple: STAPLES.has(product.id),
  };
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

