import { describe, expect, it, vi } from "vitest";
import { PRIMAT_BASE_URL } from "@/lib/stores/primat";
import { mockOffers } from "./mock";
import { fetchPrimatOffers, MAX_OFFER_PAGES } from "./primat";

const store = { chain: "willys", store_id: "2149" };
const rows = mockOffers(store);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("fetchPrimatOffers", () => {
  it("asks for the store's campaign rows and follows the cursor", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ data: rows.slice(0, 5), next_cursor: "c2" }))
      .mockResolvedValueOnce(json({ data: rows.slice(5), next_cursor: null }));

    await expect(fetchPrimatOffers("primat_pk_test", store, fetchFn)).resolves.toEqual(rows);

    expect(fetchFn.mock.calls.map(([url]) => url)).toEqual([
      `${PRIMAT_BASE_URL}/prices?stores=willys%3A2149&offers=1`,
      `${PRIMAT_BASE_URL}/prices?stores=willys%3A2149&offers=1&cursor=c2`,
    ]);
    expect(fetchFn.mock.calls[0][1]).toEqual({ headers: { Authorization: "Bearer primat_pk_test" } });
  });

  it(`stops after ${MAX_OFFER_PAGES} pages to cap the quota`, async () => {
    const fetchFn = vi.fn<typeof fetch>().mockImplementation(async () => json({ data: rows, next_cursor: "more" }));

    await fetchPrimatOffers("k", store, fetchFn);

    expect(fetchFn).toHaveBeenCalledTimes(MAX_OFFER_PAGES);
  });

  it("fails with the status when Primat refuses", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({}, 401));

    await expect(fetchPrimatOffers("k", store, fetchFn)).rejects.toMatchObject({ status: 401 });
  });
});
