import { checkBuild } from "@/lib/api";
import { describeFailure, PrimatError } from "@/lib/stores/primat";
import { storeKey } from "@/lib/stores/types";
import type { SelectedStore } from "@/lib/stores/selection";
import type { OfferRow } from "./types";

/**
 * Primat pages offers with a cursor, 100 rows a page, and can't filter them by category: a hypermarket lists
 * 1,500+ campaigns, mostly clothes, beauty and home. This caps the rows spent per store (the tryout key has
 * 2,000 a day; the Worker caches each page a day).
 */
export const MAX_OFFER_PAGES = 10;

interface PricesPage {
  data: OfferRow[];
  next_cursor: string | null;
}

/**
 * The store's current campaign rows through Matlådan's API (`GET /offers`, Primat's `/prices?offers=1`),
 * following Primat's cursor up to MAX_OFFER_PAGES pages.
 */
export async function fetchPrimatOffers(
  apiUrl: string,
  store: Pick<SelectedStore, "chain" | "store_id">,
  fetchFn: typeof fetch = fetch,
): Promise<OfferRow[]> {
  const rows: OfferRow[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_OFFER_PAGES; page++) {
    const body = await fetchPage(apiUrl, storeKey(store), cursor, fetchFn);
    rows.push(...body.data);
    cursor = body.next_cursor;
    if (!cursor) break;
  }
  return rows;
}

async function fetchPage(
  apiUrl: string,
  stores: string,
  cursor: string | null,
  fetchFn: typeof fetch,
): Promise<PricesPage> {
  const params = new URLSearchParams({ stores });
  if (cursor) params.set("cursor", cursor);

  const response = await fetchFn(`${apiUrl}/offers?${params}`);
  checkBuild(response);
  if (!response.ok) {
    throw new PrimatError(await describeFailure(response), response.status);
  }

  const body = (await response.json()) as Partial<PricesPage>;
  if (!Array.isArray(body.data)) {
    throw new PrimatError("Oväntat svar från Primat: fältet data[] saknas.");
  }
  return { data: body.data, next_cursor: body.next_cursor ?? null };
}
