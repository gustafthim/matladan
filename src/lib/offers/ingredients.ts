import type { OfferRow } from "./types";

/** The recipe API, like Tiny Plates' /pantry behind it, takes at most 20 ingredients per call. */
export const MAX_INGREDIENTS = 20;

/**
 * The offers' product names as a pantry, in offer order: pack sizes and class marks stripped
 * ("Rödkål Kl 1 2000 g" → "rödkål"), duplicates dropped, at most MAX_INGREDIENTS.
 */
export function offersToIngredients(offers: readonly OfferRow[]): string[] {
  const names = new Set<string>();
  for (const offer of offers) {
    if (names.size >= MAX_INGREDIENTS) break;
    const name = cleanProductName(offer.name);
    if (name) names.add(name);
  }
  return [...names];
}

export function cleanProductName(name: string): string {
  return name
    .toLocaleLowerCase("sv-SE")
    .replace(/\b\d+([.,]\d+)?\s*(x\s*\d+\s*)?(kg|g|hg|l|dl|cl|ml|st|p)\b\.?/g, " ")
    .replace(/\bkl\.?\s*\d\b/g, " ")
    .replace(/[,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
