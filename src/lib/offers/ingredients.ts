import type { OfferRow } from "./types";

/**
 * Top-level categories of things a lunchbox isn't cooked from. Primat passes on each chain's own tree
 * ("Hälsa & Skönhet", "Skönhet & Hygien", "Husdjur", "Kyld färdigmat"…), so this matches words, not names.
 */
const NOT_INGREDIENTS =
  /hälsa|skönhet|hygien|djur|hem|hushåll|städ|blommor|trädgård|barn|fritid|kök|godis|snacks|glass|dryck|bröd|bageri|kakor|färdigmat|delikatess/;

/**
 * Subcategories of food categories that a lunchbox isn't cooked from either: sandwich toppings, cereal,
 * flavoured yoghurt, ready meals, and the bags and foil a chain shelves with the baking. Matched per level
 * below the top one, so "Pålägg" goes but "Påläggsost" stays.
 */
const NOT_COOKED_WITH =
  /^pålägg$|påsar|folie|flingor|müsli|granola|^desserter$|bakdekoration|juice|dryck|smaksatt|färdigmat|hemmet/;

/** Lunchbox staples first: protein, then vegetables, dairy and the pantry; any other food after them. */
const PRIORITY = [/kött|fågel|chark|fisk|skaldjur|vegetarisk/, /frukt|grönt/, /mejeri|ost|ägg/, /skafferi|frys/];

/** Pack sizes such as "900g", "3x400 g", "1,5 l" or "15-pack". */
const PACK_SIZE = /\b\d+([.,]\d+)?(\s*x\s*\d+)?[\s-]*(kg|g|hg|l|dl|cl|ml|st|pack|p)\b\.?/g;

/**
 * Words about the pack, origin, grade, state or cut rather than the ingredient. Tiny Plates' /pantry
 * matches whole names, and its resolver keeps any word it can't place, so each one costs a match.
 */
const NOISE_WORDS = new Set([
  "kl",
  "klass",
  "sverige",
  "svensk",
  "svenska",
  "svenskt",
  "påse",
  "pack",
  "port",
  "portion",
  "portioner",
  "fryst",
  "frysta",
  // Fresh, a state; never "färs" (mince), which names the ingredient.
  "färsk",
  "färska",
  "hel",
  "hela",
  "bit",
  "ca",
  "kötthalt",
  "benfri",
  "nätad",
  "rimmat",
  "skivat",
  "skivad",
  "skivbar",
  "bredbar",
  "original",
  "klassikern",
  "klassisk",
  "delikatess",
  "normalsaltat",
  "nyskördade",
  "grillkrydda",
  "grillkryddade",
  "och",
  "med",
]);

/** Ingredient names, in the order they go to the recipe API, each with the offers it stands for. */
export type Pantry = ReadonlyMap<string, readonly OfferRow[]>;

/**
 * The offers as a pantry: food that is still on offer, lunchbox staples first (offer order within each
 * group), names cleaned ("Kålrot Hel Sverige Klass 1" → "kålrot"). Offers that clean to the same name
 * ("Laxfilé 400 g", "Laxfilé 800 g") share it. Every food on offer is kept, so any recipe line can show
 * its offer; how many of them the recipe search sends is the search's own limit.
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
    else pantry.set(name, [offer]);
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
  const [top, ...below] = (category ?? "").split(">").map((level) => level.trim().toLocaleLowerCase("sv-SE"));
  if (below.some((level) => NOT_COOKED_WITH.test(level))) return null;
  const index = PRIORITY.findIndex((pattern) => pattern.test(top));
  if (index !== -1) return index;
  return NOT_INGREDIENTS.test(top) ? null : PRIORITY.length;
}

/**
 * Only the words that name the ingredient. Chains name the product before the pack size and the brand
 * after it ("Falukorv Klassikern 800g Scan", "Smör Normalsaltat 82% 500g Svenskt Smör från Arla"), so
 * everything from the first pack size on goes. Digits and punctuation go too: they name nothing, and Tiny
 * Plates answered 400 invalid_parameter to "oxjärpar gräddsås fryst/1 port".
 */
export function cleanProductName(name: string): string {
  return beforePackSize(name.toLocaleLowerCase("sv-SE"))
    .replace(PACK_SIZE, " ")
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 1 && !NOISE_WORDS.has(word))
    .join(" ");
}

/** The name up to its first pack size; the whole name when the size comes first ("500 g mjölk"). */
function beforePackSize(name: string): string {
  const first = name.search(PACK_SIZE);
  return first > 0 && /\p{L}/u.test(name.slice(0, first)) ? name.slice(0, first) : name;
}

/** A food category's place in the shopping list: lunchbox staples first, as in the pantry. */
export function categoryRank(category: string | null): number {
  return rank(category) ?? PRIORITY.length + 1;
}

/**
 * The pack size an offer's name states ("Falukorv 800g", "Krossade tomater 3x400 g", "Wienerkorv 15-pack"),
 * in grams, millilitres or pieces; null when it states none.
 */
export function packSize(name: string): { amount: number; unit: "g" | "ml" | "st" } | null {
  const match = /\b(\d+(?:[.,]\d+)?)(?:\s*x\s*(\d+))?[\s-]*(kg|g|hg|l|dl|cl|ml|st|pack|p)\b/i.exec(name);
  if (!match) return null;
  const [, number, times, unit] = match;
  // "3x400 g" is three packs of 400 g: the first number counts packs, the second is the size.
  const size = Number((times ?? number).replace(",", ".")) * (times ? Number(number) : 1);
  const factor = { kg: 1000, g: 1, hg: 100, l: 1000, dl: 100, cl: 10, ml: 1, st: 1, pack: 1, p: 1 }[unit.toLowerCase()]!;
  const base = /^(kg|g|hg)$/i.test(unit) ? "g" : /^(l|dl|cl|ml)$/i.test(unit) ? "ml" : "st";
  return { amount: size * factor, unit: base };
}
