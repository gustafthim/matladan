import { describe, expect, it } from "vitest";
import { MOCK_STORES } from "./mock";
import { getStoreSource } from "./source";

describe("getStoreSource", () => {
  it("serves the mock stores when Primat is not configured", async () => {
    const source = getStoreSource(false, "https://api.example.test");

    expect(source.kind).toBe("mock");
    await expect(source.load()).resolves.toEqual(MOCK_STORES);
  });

  it("serves the mock stores when there is no API to ask", () => {
    expect(getStoreSource(true, "").kind).toBe("mock");
  });

  it("uses Primat through the API when both are configured", () => {
    expect(getStoreSource(true, "https://api.example.test").kind).toBe("primat");
  });
});
