import { chainLabel, type Store } from "./types";

export const MAX_RESULTS = 8;

/** Matches stores whose chain, name, city, postcode or address contain every word of the query. */
export function searchStores(stores: readonly Store[], query: string, limit = MAX_RESULTS): Store[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  const matches: Store[] = [];
  for (const store of stores) {
    if (matches.length >= limit) break;
    const haystack = searchableText(store);
    if (terms.every((term) => haystack.includes(term))) matches.push(store);
  }
  return matches;
}

function searchableText(store: Store): string {
  const postcode = store.postcode ?? "";
  return normalize(
    [chainLabel(store.chain), store.name, store.city, postcode, postcode.replace(/\s/g, ""), store.address]
      .filter(Boolean)
      .join(" "),
  );
}

function normalize(text: string): string {
  return text.toLocaleLowerCase("sv-SE").trim();
}
