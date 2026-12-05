import type { RecipeKind } from "./emoji";

/** The colour a recipe's card is drawn in: a field at the top that fades into a light tone the title sits on. */
export type CardTone = "oat" | "peach" | "tomato" | "wood" | "shade";

/**
 * One tone per family of dishes, for the recipe card (WeeklyLunchboxes.module.css, `[data-tone]`) and the week's
 * stacks of lunchboxes (WeekPlanner.module.css), so a lunchbox has the colour of the card it was chosen from.
 */
const TONE_BY_KIND: Record<RecipeKind, CardTone> = {
  fisk: "oat",
  pasta: "oat",
  ris: "oat",
  skaldjur: "peach",
  gryta: "peach",
  streetfood: "peach",
  kyckling: "tomato",
  kott: "wood",
  agg: "shade",
  baljvaxter: "shade",
  sallad: "shade",
  gront: "shade",
  ovrigt: "shade",
};

export function cardTone(kind: RecipeKind): CardTone {
  return TONE_BY_KIND[kind];
}
