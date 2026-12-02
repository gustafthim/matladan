import { describe, expect, it } from "vitest";
import { MOCK_STORES } from "./mock";
import { searchStores } from "./search";

const names = (query: string, limit?: number) => searchStores(MOCK_STORES, query, limit).map((s) => s.name);

describe("searchStores", () => {
  it("returns nothing for an empty or blank query", () => {
    expect(names("")).toEqual([]);
    expect(names("   ")).toEqual([]);
  });

  it("matches city case-insensitively, å/ä/ö included", () => {
    expect(names("UPPSALA")).toEqual(["ICA Nära Exempelgatan", "Willys Exempelcentrum"]);
    expect(names("GÖTEBORG")).toEqual(["ICA Kvantum Testvägen"]);
  });

  it("matches the chain's display name, not only its code", () => {
    expect(names("city gross")).toEqual(["City Gross Exempelby"]);
    expect(names("hemköp")).toEqual(["Hemköp Provtorget"]);
  });

  it("matches a postcode with or without its space", () => {
    expect(names("753 20")).toEqual(["ICA Nära Exempelgatan"]);
    expect(names("75320")).toEqual(["ICA Nära Exempelgatan"]);
  });

  it("requires every word to match", () => {
    expect(names("ica uppsala")).toEqual(["ICA Nära Exempelgatan"]);
    expect(names("lidl uppsala")).toEqual([]);
  });

  it("stops at the limit", () => {
    expect(names("e", 3)).toHaveLength(3);
  });
});
