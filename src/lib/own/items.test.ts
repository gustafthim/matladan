import { describe, expect, it } from "vitest";
import { addItem, MAX_OWN_ITEMS, NO_OWN_ITEMS, ownName, parseOwnItems, removeItem } from "./items";

describe("ownName", () => {
  // The Worker keeps only letters (letters_only in api/src/query.rs) and answers with those names in `onSale`.
  it("reads an item as the Worker does: letters, lower-cased, one space between words", () => {
    expect(ownName("  Crème  fraiche 34 % ")).toBe("crème fraiche");
    expect(ownName("Kycklingfilé")).toBe("kycklingfilé");
    expect(ownName("Ägg 12-pack")).toBe("ägg pack");
    expect(ownName("100 %")).toBe("");
  });
});

describe("addItem", () => {
  it("adds the item as typed, trimmed, at the end", () => {
    expect(addItem(["paprika"], "  Crème   fraiche ")).toEqual(["paprika", "Crème fraiche"]);
  });

  it("adds no item twice, whatever its case or spacing", () => {
    expect(addItem(["Paprika"], "paprika ")).toEqual(["Paprika"]);
    expect(addItem(["crème fraiche"], "Crème Fraiche")).toEqual(["crème fraiche"]);
  });

  it("adds nothing that names no ingredient", () => {
    expect(addItem([], "   ")).toEqual([]);
    expect(addItem([], "42 %")).toEqual([]);
  });

  it("stops at ten items", () => {
    const full = Array.from({ length: MAX_OWN_ITEMS }, (_, i) => `vara ${String.fromCharCode(97 + i)}`);
    expect(addItem(full, "paprika")).toEqual(full);
    expect(MAX_OWN_ITEMS).toBe(10);
  });
});

describe("removeItem", () => {
  it("takes the one item away and keeps the order", () => {
    expect(removeItem(["kycklingfilé", "paprika", "lök"], "paprika")).toEqual(["kycklingfilé", "lök"]);
  });
});

describe("parseOwnItems", () => {
  it("reads back what Mina fynd stored", () => {
    const stored = JSON.stringify({ items: ["kycklingfilé", "paprika"], match: "all", withOffers: false });
    expect(parseOwnItems(stored)).toEqual({ items: ["kycklingfilé", "paprika"], match: "all", withOffers: false });
  });

  it("starts with no items, any of them, and the offers on", () => {
    expect(parseOwnItems(null)).toEqual(NO_OWN_ITEMS);
    expect(NO_OWN_ITEMS).toEqual({ items: [], match: "any", withOffers: true });
  });

  it("drops what isn't an item, a repeat, and anything it can't read", () => {
    expect(
      parseOwnItems(JSON.stringify({ items: ["lök", 7, "Lök", "", null], match: "alla", withOffers: "ja" })),
    ).toEqual({ items: ["lök"], match: "any", withOffers: true });
    expect(parseOwnItems("{inte json")).toEqual(NO_OWN_ITEMS);
    expect(parseOwnItems("null")).toEqual(NO_OWN_ITEMS);
  });

  it("keeps the first ten of a longer list", () => {
    const many = Array.from({ length: 12 }, (_, i) => `vara ${String.fromCharCode(97 + i)}`);
    expect(parseOwnItems(JSON.stringify({ items: many })).items).toEqual(many.slice(0, MAX_OWN_ITEMS));
    expect(parseOwnItems("{inte json")).toEqual(NO_OWN_ITEMS);
    expect(parseOwnItems("null")).toEqual(NO_OWN_ITEMS);
  });
});
