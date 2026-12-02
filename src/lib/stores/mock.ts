import type { Store } from "./types";

/**
 * Made-up stores in the shape of Primat's `Store` schema, served while no Primat key is configured.
 * The names and addresses are fictional on purpose: Primat's terms forbid redistributing its data.
 */
export const MOCK_STORES: Store[] = [
  mockStore("ica", "m-ica-1", "ICA Nära Exempelgatan", "Exempelgatan 1", "753 20", "Uppsala", "full"),
  mockStore("ica", "m-ica-2", "ICA Kvantum Testvägen", "Testvägen 12", "411 05", "Göteborg", "full"),
  mockStore("coop", "m-coop-1", "Coop Exempeltorget", "Exempeltorget 3", "114 30", "Stockholm", "full"),
  mockStore("coop", "m-coop-2", "Stora Coop Provgatan", "Provgatan 8", "211 20", "Malmö", "full"),
  mockStore("willys", "m-willys-1", "Willys Exempelcentrum", "Centrumvägen 5", "754 50", "Uppsala", "full"),
  mockStore("hemkop", "m-hemkop-1", "Hemköp Provtorget", "Provtorget 2", "113 50", "Stockholm", "full"),
  mockStore("lidl", "m-lidl-1", "Lidl Testgatan", "Testgatan 40", "582 22", "Linköping", "offers_only"),
  mockStore("citygross", "m-citygross-1", "City Gross Exempelby", "Byvägen 9", "302 41", "Halmstad", "full"),
];

function mockStore(
  chain: string,
  store_id: string,
  name: string,
  address: string,
  postcode: string,
  city: string,
  tier: Store["tier"],
): Store {
  return {
    chain,
    store_id,
    name,
    address,
    postcode,
    city,
    coordinates: { latitude: null, longitude: null },
    available: true,
    tier,
    confirmed_at: null,
  };
}
