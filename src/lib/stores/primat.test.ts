import { describe, expect, it, vi } from "vitest";
import { MOCK_STORES } from "./mock";
import { fetchPrimatStores, PRIMAT_BASE_URL, PrimatError } from "./primat";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("fetchPrimatStores", () => {
  it("calls /stores with the key as a bearer token and returns data[]", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ data: MOCK_STORES, count: MOCK_STORES.length }));

    const stores = await fetchPrimatStores("primat_pk_test", fetchFn);

    expect(stores).toEqual(MOCK_STORES);
    expect(fetchFn).toHaveBeenCalledWith(`${PRIMAT_BASE_URL}/stores`, {
      headers: { Authorization: "Bearer primat_pk_test" },
    });
  });

  it("surfaces Primat's own error message and the status", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ error: { code: "invalid_api_key", message: "Pass a valid API key." } }, 401));

    const error = await fetchPrimatStores("bad", fetchFn).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PrimatError);
    expect(error).toMatchObject({ status: 401, message: "Primat svarade med HTTP 401. Pass a valid API key." });
  });

  it("falls back to the status when the error body is not JSON", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("Bad gateway", { status: 502 }));

    await expect(fetchPrimatStores("k", fetchFn)).rejects.toMatchObject({
      status: 502,
      message: "Primat svarade med HTTP 502.",
    });
  });

  it("rejects a 200 response without data[]", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ stores: [] }));

    await expect(fetchPrimatStores("k", fetchFn)).rejects.toThrow("fältet data[] saknas");
  });
});
