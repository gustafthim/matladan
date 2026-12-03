import { describe, expect, it } from "vitest";
import { offerLink } from "./link";

const offer = (chain: string, name = "Kycklingfilé 900g Kronfågel", store_id = "1003571") => ({ chain, store_id, name });

describe("offerLink", () => {
  it("searches ICA's online shop of the offer's own store", () => {
    expect(offerLink(offer("ica"))).toEqual({
      chain: "ICA",
      href: "https://handlaprivatkund.ica.se/stores/1003571/search?q=Kycklingfil%C3%A9%20900g%20Kronf%C3%A5gel",
    });
  });

  it("gives no ICA link for a store id ICA's shop doesn't have", () => {
    expect(offerLink(offer("ica", "Kycklingfilé", "m-ica-1"))).toBeNull();
  });

  it.each([
    ["coop", "Coop", "https://www.coop.se/handla/sok/?q=Laxfil%C3%A9"],
    ["willys", "Willys", "https://www.willys.se/sok?q=Laxfil%C3%A9"],
    ["hemkop", "Hemköp", "https://www.hemkop.se/sok?q=Laxfil%C3%A9"],
    ["lidl", "Lidl", "https://www.lidl.se/q/search?q=Laxfil%C3%A9"],
    ["citygross", "City Gross", "https://www.citygross.se/sok?Q=Laxfil%C3%A9"],
  ])("searches %s's site for the offer's name", (chain, label, href) => {
    expect(offerLink(offer(chain, "Laxfilé", "s-1"))).toEqual({ chain: label, href });
  });

  it("encodes everything a name can hold, so it never leaves the query", () => {
    expect(offerLink(offer("willys", " Bröd & smör 50% #1/2 "))?.href).toBe(
      "https://www.willys.se/sok?q=Br%C3%B6d%20%26%20sm%C3%B6r%2050%25%20%231%2F2",
    );
  });

  it("gives no link for a chain it doesn't know or a name that is empty", () => {
    expect(offerLink(offer("torgboden"))).toBeNull();
    expect(offerLink(offer("willys", "  "))).toBeNull();
  });
});
