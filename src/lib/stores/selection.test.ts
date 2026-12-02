import { describe, expect, it } from "vitest";
import { MOCK_STORES } from "./mock";
import { parseSelection, serializeSelection } from "./selection";

describe("store selection storage", () => {
  it("round-trips only the fields the app remembers", () => {
    const store = MOCK_STORES[0];

    expect(parseSelection(serializeSelection(store))).toEqual({
      chain: store.chain,
      store_id: store.store_id,
      name: store.name,
      address: store.address,
      city: store.city,
    });
  });

  it.each([null, "", "not json", "42", "null", '{"chain":"ica"}', '{"chain":1,"store_id":"x","name":"y"}'])(
    "treats %j as no selection",
    (raw) => {
      expect(parseSelection(raw)).toBeNull();
    },
  );
});
