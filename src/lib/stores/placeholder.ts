import type { TypingHint } from "@/lib/typing";

/**
 * What the store search hints at, a city and a chain by turns. Every example finds stores with the search in
 * `search.ts` (city and chain name are part of what it matches), checked in `placeholder.test.ts`.
 */
export const STORE_HINT: TypingHint = {
  prefix: "t.ex. ",
  resting: "Uppsala eller Willys",
  examples: ["Uppsala", "Willys", "Göteborg", "Coop"],
};

/** The same in demo mode, with the demo's made-up chains (public/demo-data.json). */
export const DEMO_STORE_HINT: TypingHint = {
  prefix: "t.ex. ",
  resting: "Uppsala eller Matkällan",
  examples: ["Uppsala", "Matkällan", "Göteborg", "Torgboden"],
};
