import { describe, expect, it } from "vitest";
import { mockOffers } from "./mock";
import { offerFacts } from "./format";
import type { OfferRow } from "./types";

const offer = (overrides: Partial<OfferRow>): OfferRow => ({ ...mockOffers({ chain: "willys", store_id: "1" })[0], ...overrides });
const normalizeSpaces = (text: string | null) => text?.replace(/\s/g, " ") ?? null;

describe("offerFacts", () => {
  it("shows the offer price, the higher usual price and the last Swedish day", () => {
    const facts = offerFacts(offer({ price: 28.29, offer_price: 24.5, offer_valid_until: "2026-12-25T22:59:59Z" }));

    expect(normalizeSpaces(facts.price)).toBe("24,50 kr");
    expect(normalizeSpaces(facts.usualPrice)).toBe("28,29 kr");
    expect(facts.until).toBe("25 dec.");
  });

  it("reads an end just before midnight UTC as the Swedish day it falls on", () => {
    expect(offerFacts(offer({ offer_valid_until: "2026-12-06T23:30:00Z" })).until).toBe("7 dec.");
  });

  it("shows a multi-buy as the chain's text with the usual price per item, never as one item's price", () => {
    const facts = offerFacts(offer({ price: 13.9, offer_price: 10, offer_label: "2 för 10" }));

    expect(facts.price).toBe("2 för 10 kr");
    expect(normalizeSpaces(facts.usualPrice)).toBe("13,90 kr/st");
    expect(facts.label).toBeNull();
  });

  it("keeps the chain's text beside a plain offer price", () => {
    expect(offerFacts(offer({ offer_label: "Veckans pris" })).label).toBe("Veckans pris");
  });

  it("tells a members-only price from a campaign everyone gets", () => {
    const stammis = offerFacts(offer({ price: 115.95, offer_price: 99.5, member_price: 99.5 }));

    expect(stammis.member).toBe(true);
    expect(normalizeSpaces(stammis.price)).toBe("99,50 kr");
    expect(normalizeSpaces(stammis.usualPrice)).toBe("115,95 kr");
    expect(offerFacts(offer({ price: 115.95, offer_price: 99.5, member_price: null })).member).toBe(false);
  });

  it("leaves out what Primat doesn't know", () => {
    const facts = offerFacts(offer({ price: null, offer_price: 15, offer_valid_until: null }));

    expect(facts.usualPrice).toBeNull();
    expect(facts.until).toBeNull();
  });
});
