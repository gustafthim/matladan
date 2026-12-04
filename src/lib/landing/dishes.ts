/**
 * The notes on the landing's table (design lab idea E3, "Rätter, inte priser"): each asks about something that
 * may be cheap this week and answers with a dish. Never a price or a product, so the landing promises no offer
 * the visitor's store may not have.
 */
export interface Dish {
  /** The small line: the question ("Fisk på rea?") or what the dish is made of ("av veckans reavaror"). */
  hint: string;
  /** The big line: the dish. */
  dish: string;
  /** Whether the hint stands above the dish (a question) or below it (an aside). */
  hintFirst: boolean;
  icon: "fish" | "leaf" | "pot" | null;
  size: "s" | "m" | "l";
  /** Degrees the note is turned, as if dropped on the table. */
  tilt: number;
  /** How the note arrives: falls and bounces, pops up, or slides in from its own side. */
  enter: "drop" | "pop" | "slide";
  /** A tomato note instead of a cream one. */
  accent: boolean;
}

function note(
  hint: string,
  dish: string,
  icon: Dish["icon"],
  size: Dish["size"],
  tilt: number,
  enter: Dish["enter"],
  { aside = false, accent = false } = {},
): Dish {
  return { hint, dish, hintFirst: !aside, icon, size, tilt, enter, accent };
}

export const DISHES: readonly Dish[] = [
  note("Fisk på rea?", "→ Laxsoppa", "fish", "l", -3, "drop"),
  note("Kyckling billig i veckan?", "Wok!", null, "m", 2.5, "pop", { accent: true }),
  note("av veckans reavaror", "Krämig pasta", "pot", "m", -2, "slide", { aside: true }),
  note("Ägg på rea?", "→ Ugnsfrittata", null, "s", 3.5, "drop"),
  note("när baljväxterna är billiga", "Linsgryta", "leaf", "l", 2, "slide", { aside: true }),
  note("Billig broccoli?", "Grönsakswok!", "leaf", "s", -3.5, "pop", { accent: true }),
  note("Torsk på rea?", "→ Fiskgratäng", "fish", "m", 3, "slide"),
  note("om kycklingen är billig", "Kycklinggryta", "pot", "s", -2.5, "drop", { aside: true }),
  note("Rotfrukter på rea?", "Soppa!", "pot", "l", 2, "pop", { accent: true }),
  note("Färs på rea?", "→ Tacos", null, "m", -3, "drop"),
  note("av det som är billigt", "Grönsakssoppa", "leaf", "m", 3, "slide", { aside: true }),
  note("Räkor på rea?", "→ Räkpasta", "fish", "s", -2, "pop"),
  note("Halloumi billig?", "Ugnsgrönsaker!", "leaf", "m", 3.5, "drop", { accent: true }),
  note("av veckans fynd", "Pastasallad", null, "s", -3, "slide", { aside: true }),
  note("Lax på rea?", "→ Laxpasta med spenat", "fish", "m", 2.5, "pop"),
  note("när kikärtorna är billiga", "Kikärtscurry", "leaf", "l", -2, "drop", { aside: true }),
];
