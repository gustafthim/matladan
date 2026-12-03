import { describe, expect, it } from "vitest";
import { multiBuy } from "./multibuy";

const offer = (offer_label: string | null, price: number | null = 5, multi: { count?: number; price?: number } = {}) => ({
  price,
  offer_label,
  multi_count: multi.count ?? null,
  multi_price: multi.price ?? null,
});

describe("multiBuy", () => {
  it("reads the chain's 'N för X' as N items for X kronor together", () => {
    expect(multiBuy(offer("3 för 10"))).toEqual({ count: 3, total: 10, label: "3 för 10 kr" });
    expect(multiBuy(offer("2 för 10 kr"))).toEqual({ count: 2, total: 10, label: "2 för 10 kr" });
    expect(multiBuy(offer("2 för 105,80"))).toEqual({ count: 2, total: 105.8, label: "2 för 105,80 kr" });
    expect(multiBuy(offer("Köp 2 st för 25:-"))).toEqual({ count: 2, total: 25, label: "2 för 25 kr" });
  });

  it("reads '3 för 2' as three for the usual price of two, and only with the usual price", () => {
    expect(multiBuy(offer("3 för 2", 12.9))).toEqual({ count: 3, total: 25.8, label: "3 för 2" });
    expect(multiBuy(offer("Köp 3 betala för 2", 10))).toEqual({ count: 3, total: 20, label: "3 för 2" });
    expect(multiBuy(offer("3 för 2", null))).toBeNull();
  });

  it("takes '3 för 2 kr' as a price", () => {
    expect(multiBuy(offer("3 för 2 kr"))).toEqual({ count: 3, total: 2, label: "3 för 2 kr" });
  });

  it("falls back to Primat's count and price per item", () => {
    expect(multiBuy(offer(null, 9, { count: 5, price: 7 }))).toEqual({ count: 5, total: 35, label: "5 för 35 kr" });
    expect(multiBuy(offer("Veckans pris", 9, { count: 2, price: 12.45 }))).toEqual({
      count: 2,
      total: 24.9,
      label: "2 för 24,90 kr",
    });
  });

  it("prefers the chain's text to Primat's fields", () => {
    expect(multiBuy(offer("2 för 10", 9, { count: 3, price: 4 }))?.label).toBe("2 för 10 kr");
  });

  it("is null for an offer that isn't a multi-buy", () => {
    expect(multiBuy(offer(null))).toBeNull();
    expect(multiBuy(offer("Veckans pris"))).toBeNull();
    expect(multiBuy(offer("Extrapris"))).toBeNull();
    expect(multiBuy(offer("1 för 10"))).toBeNull();
    expect(multiBuy(offer("2 för 0"))).toBeNull();
    expect(multiBuy(offer(null, 5, { count: 1, price: 4 }))).toBeNull();
  });
});
