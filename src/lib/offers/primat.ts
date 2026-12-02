import { PRIMAT_BASE_URL, PrimatError } from "@/lib/stores/primat";
import { storeKey } from "@/lib/stores/types";
import type { SelectedStore } from "@/lib/stores/selection";
import type { OfferRow } from "./types";

/** Primat pages offers with a cursor; a store's campaigns fit in a few pages, and this caps the quota spent. */
export const MAX_OFFER_PAGES = 3;

interface PricesPage {
  data: OfferRow[];
  next_cursor: string | null;
}

/** The store's current campaign rows (`offers=1`), following Primat's cursor up to MAX_OFFER_PAGES pages. */
export async function fetchPrimatOffers(
  apiKey: string,
  store: Pick<SelectedStore, "chain" | "store_id">,
  fetchFn: typeof fetch = fetch,
): Promise<OfferRow[]> {
  const rows: OfferRow[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_OFFER_PAGES; page++) {
    const body = await fetchPage(apiKey, storeKey(store), cursor, fetchFn);
    rows.push(...body.data);
    cursor = body.next_cursor;
    if (!cursor) break;
  }
  return rows;
}

async function fetchPage(
  apiKey: string,
  stores: string,
  cursor: string | null,
  fetchFn: typeof fetch,
): Promise<PricesPage> {
  const params = new URLSearchParams({ stores, offers: "1" });
  if (cursor) params.set("cursor", cursor);

  const response = await fetchFn(`${PRIMAT_BASE_URL}/prices?${params}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!response.ok) {
    throw new PrimatError(`Primat svarade med HTTP ${response.status} på erbjudandena.`, response.status);
  }

  const body = (await response.json()) as Partial<PricesPage>;
  if (!Array.isArray(body.data)) {
    throw new PrimatError("Oväntat svar från Primat: fältet data[] saknas.");
  }
  return { data: body.data, next_cursor: body.next_cursor ?? null };
}
