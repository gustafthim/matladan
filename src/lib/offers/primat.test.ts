import { describe, expect, it, vi } from "vitest";
import { mockOffers } from "./mock";
import { fetchPrimatOffers, MAX_OFFER_PAGES } from "./primat";

const apiUrl = "https://api.example.test";
const store = { chain: "willys", store_id: "2149" };
const rows = mockOffers(store);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("fetchPrimatOffers", () => {
  it("asks the API for the store's offers and follows the cursor", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ data: rows.slice(0, 5), next_cursor: "c2" }))
      .mockResolvedValueOnce(json({ data: rows.slice(5), next_cursor: null }));

    await expect(fetchPrimatOffers(apiUrl, store, fetchFn)).resolves.toEqual(rows);

    expect(fetchFn.mock.calls).toEqual([
      [`${apiUrl}/offers?stores=willys%3A2149`],
      [`${apiUrl}/offers?stores=willys%3A2149&cursor=c2`],
    ]);
  });

  it(`stops after ${MAX_OFFER_PAGES} pages to cap the rows spent`, async () => {
    const fetchFn = vi.fn<typeof fetch>().mockImplementation(async () => json({ data: rows, next_cursor: "more" }));

    await fetchPrimatOffers(apiUrl, store, fetchFn);

    expect(fetchFn).toHaveBeenCalledTimes(MAX_OFFER_PAGES);
  });

  it("fails with the API's status and message", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ error: { code: "price_quota_reached", message: "Priskällans kvot är slut." } }, 429));

    await expect(fetchPrimatOffers(apiUrl, store, fetchFn)).rejects.toMatchObject({
      status: 429,
      code: "price_quota_reached",
      message: "Priskällan svarade med HTTP 429. Priskällans kvot är slut.",
    });
  });
});
