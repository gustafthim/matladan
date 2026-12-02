import type { OfferRow } from "./types";

/** The recipe API, like Tiny Plates' /pantry behind it, takes at most 20 ingredients per call. */
export const MAX_INGREDIENTS = 20;

/**
 * Top-level categories of things a lunchbox isn't cooked from. Primat passes on each chain's own tree
 * ("Hälsa & Skönhet", "Skönhet & Hygien", "Husdjur", "Kyld färdigmat"…), so this matches words, not names.
 */
const NOT_INGREDIENTS =
  /hälsa|skönhet|hygien|djur|hem|hushåll|städ|blommor|trädgård|barn|fritid|kök|godis|snacks|glass|dryck|bröd|bageri|kakor|färdigmat|delikatess/;

/** Lunchbox staples first: protein, then vegetables, dairy and the pantry; any other food after them. */
const PRIORITY = [/kött|fågel|chark|fisk|skaldjur|vegetarisk/, /frukt|grönt/, /mejeri|ost|ägg/, /skafferi|frys/];

/** Pack sizes such as "900g", "3x400 g" or "1,5 l". */
const PACK_SIZE = /\b\d+([.,]\d+)?\s*(x\s*\d+\s*)?(kg|g|hg|l|dl|cl|ml|st|p)\b\.?/g;

/** Words about the pack, origin, grade or state rather than the ingredient. */
const NOISE_WORDS = new Set([
  "kl",
  "klass",
  "sverige",
  "svensk",
  "svenska",
  "påse",
  "port",
  "portion",
  "portioner",
  "fryst",
  "frysta",
  "hel",
  "hela",
  "ca",
]);

/** Ingredient names, in the order they go to the recipe API, each with the offers it stands for. */
export type Pantry = ReadonlyMap<string, readonly OfferRow[]>;

/**
 * The offers as a pantry: food that is still on offer, lunchbox staples first (offer order within each
 * group), names cleaned ("Kålrot Hel Sverige Klass 1" → "kålrot"), at most MAX_INGREDIENTS names. Offers
 * that clean to the same name ("Laxfilé 400 g", "Laxfilé 800 g") share it.
 */
export function offersToPantry(offers: readonly OfferRow[], now: Date = new Date()): Pantry {
  const ranked = offers
    .filter((offer) => !hasEnded(offer, now))
    .map((offer) => ({ offer, rank: rank(offer.category) }))
    .filter((entry): entry is { offer: OfferRow; rank: number } => entry.rank !== null)
    .sort((a, b) => a.rank - b.rank);

  const pantry = new Map<string, OfferRow[]>();
  for (const { offer } of ranked) {
    const name = cleanProductName(offer.name);
    if (!name) continue;
    const shared = pantry.get(name);
    if (shared) shared.push(offer);
    else if (pantry.size < MAX_INGREDIENTS) pantry.set(name, [offer]);
  }
  return pantry;
}

/** Primat can still list an offer whose last day has passed (it refreshes a store every few hours). */
function hasEnded(offer: OfferRow, now: Date): boolean {
  if (!offer.offer_valid_until) return false;
  const until = Date.parse(offer.offer_valid_until);
  return !Number.isNaN(until) && until < now.getTime();
}

/**
 * null for a category that isn't food to cook with; otherwise its place in line (lower first).
 * The staples are matched first, so "Fisk & Skaldjur" is fish, not "djur".
 */
function rank(category: string | null): number | null {
  const top = (category ?? "").split(">")[0].trim().toLocaleLowerCase("sv-SE");
  const index = PRIORITY.findIndex((pattern) => pattern.test(top));
  if (index !== -1) return index;
  return NOT_INGREDIENTS.test(top) ? null : PRIORITY.length;
}

/**
 * Only the words that name the ingredient. Digits and punctuation go too: they name nothing, and Tiny
 * Plates answered 400 invalid_parameter to "oxjärpar gräddsås fryst/1 port".
 */
export function cleanProductName(name: string): string {
  return name
    .toLocaleLowerCase("sv-SE")
    .replace(PACK_SIZE, " ")
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 1 && !NOISE_WORDS.has(word))
    .join(" ");
}
