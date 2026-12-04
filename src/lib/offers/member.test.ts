import { describe, expect, it } from "vitest";
import { isMemberOffer, memberPriceName, publicPrice } from "./member";

describe("isMemberOffer", () => {
  it("is a campaign whose price is the members' price", () => {
    expect(isMemberOffer({ price: 115.95, offer_price: 99.5, member_price: 99.5 })).toBe(true);
  });

  it("is not a public campaign, beside a member price or without one", () => {
    expect(isMemberOffer({ price: 115.95, offer_price: 99.5, member_price: 89.5 })).toBe(false);
    expect(isMemberOffer({ price: 115.95, offer_price: 99.5, member_price: null })).toBe(false);
    expect(isMemberOffer({ price: 115.95, offer_price: 99.5 })).toBe(false);
  });
});

describe("publicPrice", () => {
  it("is the usual price for a members-only campaign", () => {
    expect(publicPrice({ price: 115.95, offer_price: 99.5, member_price: 99.5 })).toBe(115.95);
    expect(publicPrice({ price: null, offer_price: 99.5, member_price: 99.5 })).toBeNull();
  });

  it("is the campaign price everyone gets, else the usual price", () => {
    expect(publicPrice({ price: 115.95, offer_price: 99.5, member_price: null })).toBe(99.5);
    expect(publicPrice({ price: 115.95, offer_price: null, member_price: null })).toBe(115.95);
  });
});

describe("memberPriceName", () => {
  it("names the members' price as the chain does", () => {
    expect(memberPriceName("ica")).toBe("Stammispris");
    expect(memberPriceName("hemkop")).toBe("Klubbpris");
    expect(memberPriceName("coop")).toBe("Medlemspris");
  });
});
