/** The most items Mina fynd takes: at 10 the field says "Högst 10 varor" until a chip is removed. */
export const MAX_OWN_ITEMS = 10;

/** Where Mina fynd keeps its items, its toggle and its switch, across visits and stores. */
export const OWN_STORAGE_KEY = "matladan:fynd:v1";

/** "Någon av varorna" (a recipe uses at least one item) or "Alla varor" (it uses every one). */
export type OwnMatch = "any" | "all";

/** What Mina fynd remembers: the items as typed, "Någon av varorna | Alla varor" and "Ta med veckans erbjudanden". */
export interface OwnItems {
  items: string[];
  match: OwnMatch;
  withOffers: boolean;
}

/** The first visit: no items, "Någon av varorna", and the week's offers along. */
export const NO_OWN_ITEMS: OwnItems = { items: [], match: "any", withOffers: true };

/**
 * An item as the Worker reads it (`letters_only` in api/src/query.rs): its letters, lower-cased, one space between
 * words. So "Crème fraiche 34 %" is "crème fraiche", and the names the Worker answers with in `onSale` are these.
 */
export function ownName(text: string): string {
  return text
    .split(/[^\p{L}]+/u)
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("sv-SE");
}

/** The item as typed, trimmed and with single spaces, so a chip reads as the visitor wrote it. */
function tidy(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/**
 * The items with one more at the end, unless it names nothing, is there already (by `ownName`, so "Paprika" is
 * "paprika") or the list is full.
 */
export function addItem(items: readonly string[], text: string): string[] {
  const item = tidy(text);
  const name = ownName(item);
  if (!name || items.length >= MAX_OWN_ITEMS || items.some((existing) => ownName(existing) === name)) {
    return [...items];
  }
  return [...items, item];
}

export function removeItem(items: readonly string[], item: string): string[] {
  return items.filter((existing) => existing !== item);
}

/** The stored items and choices; the first visit's for anything that isn't what Mina fynd wrote (a hand edit). */
export function parseOwnItems(raw: string | null): OwnItems {
  if (!raw) return NO_OWN_ITEMS;
  try {
    const value = JSON.parse(raw) as Partial<OwnItems> | null;
    const typed = Array.isArray(value?.items) ? value.items.filter((item): item is string => typeof item === "string") : [];
    return {
      items: typed.reduce<string[]>((items, item) => addItem(items, item), []),
      match: value?.match === "all" ? "all" : "any",
      withOffers: typeof value?.withOffers === "boolean" ? value.withOffers : true,
    };
  } catch {
    return NO_OWN_ITEMS;
  }
}
