import { describe, expect, it, vi } from "vitest";
import { MOCK_STORES } from "./mock";
import { fetchPrimatStores, PrimatError } from "./primat";

const apiUrl = "https://api.example.test";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("fetchPrimatStores", () => {
  it("asks the API for /stores, with no key, and returns data[]", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ data: MOCK_STORES, count: MOCK_STORES.length }));

    const stores = await fetchPrimatStores(apiUrl, fetchFn);

    expect(stores).toEqual(MOCK_STORES);
    expect(fetchFn).toHaveBeenCalledWith(`${apiUrl}/stores`);
  });

  it("surfaces the API's own error message and the status", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      json(
        {
          error: {
            code: "price_source_refused",
            message: "Priskällan nekade vår API-nyckel (HTTP 401, tryout_expired).",
          },
        },
        502,
      ),
    );

    const error = await fetchPrimatStores(apiUrl, fetchFn).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PrimatError);
    expect(error).toMatchObject({
      status: 502,
      code: "price_source_refused",
      message: "Priskällan svarade med HTTP 502. Priskällan nekade vår API-nyckel (HTTP 401, tryout_expired).",
    });
  });

  it("falls back to the status when the error body is not JSON", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("Bad gateway", { status: 502 }));

    await expect(fetchPrimatStores(apiUrl, fetchFn)).rejects.toMatchObject({
      status: 502,
      message: "Priskällan svarade med HTTP 502.",
    });
  });

  it("rejects a 200 response without data[]", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ stores: [] }));

    await expect(fetchPrimatStores(apiUrl, fetchFn)).rejects.toThrow("fältet data[] saknas");
  });
});
