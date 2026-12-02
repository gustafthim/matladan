import { describe, expect, it } from "vitest";
import { MOCK_STORES } from "./mock";
import { getStoreSource } from "./source";

describe("getStoreSource", () => {
  it("serves the mock stores when no Primat key is configured", async () => {
    const source = getStoreSource("");

    expect(source.kind).toBe("mock");
    await expect(source.load()).resolves.toEqual(MOCK_STORES);
  });

  it("uses Primat when a key is configured", () => {
    expect(getStoreSource("primat_pk_test").kind).toBe("primat");
  });
});
