/**
 * Reading and scaling the amount a recipe line starts with ("500 g nötfärs", "1 ½ dl grädde", "2–3 klyftor
 * vitlök"). Both recipe sources write the amount first: the demo by hand, Tiny Plates from its structured
 * quantity. A line without one ("salt", "chili") is left as it is.
 */

export interface Quantity {
  value: number;
  /** The top of a range ("2–3"). */
  max: number | null;
  /** The unit as written, lower-cased; null for a count of things ("2 morötter"). */
  unit: string | null;
  /** The text after the amount and the unit, with its leading space. */
  rest: string;
}

/** Units and their plural, as Swedish recipes write them; a measure is the same in both. */
const UNITS: Record<string, string> = {
  g: "g",
  kg: "kg",
  hg: "hg",
  ml: "ml",
  cl: "cl",
  dl: "dl",
  l: "l",
  msk: "msk",
  tsk: "tsk",
  krm: "krm",
  st: "st",
  klyfta: "klyftor",
  burk: "burkar",
  paket: "paket",
  påse: "påsar",
  kruka: "krukor",
  ask: "askar",
  förpackning: "förpackningar",
  bit: "bitar",
  knippe: "knippen",
  nypa: "nypor",
  skiva: "skivor",
  tärning: "tärningar",
};

/** Singular and plural of the things recipes count most, and the adjectives before them. */
const COUNTED: Record<string, string> = {
  gul: "gula",
  röd: "röda",
  stor: "stora",
  liten: "små",
  lök: "lökar",
  rödlök: "rödlökar",
  purjolök: "purjolökar",
  morot: "morötter",
  gurka: "gurkor",
  citron: "citroner",
  tomat: "tomater",
  potatis: "potatisar",
  sötpotatis: "sötpotatisar",
  palsternacka: "palsternackor",
  avokado: "avokador",
  äpple: "äpplen",
  paprika: "paprikor",
  buljongtärning: "buljongtärningar",
  grönsaksbuljongtärning: "grönsaksbuljongtärningar",
  kycklingbuljongtärning: "kycklingbuljongtärningar",
};

const SINGULAR = new Map([...Object.entries(UNITS), ...Object.entries(COUNTED)].map(([one, many]) => [many, one]));
const PLURAL = new Map(Object.entries({ ...UNITS, ...COUNTED }));

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };

/** "1", "1,5", "1 ½", "½", "1 1/2" or "1/2", at the start of the text. */
const NUMBER = /^(?:(\d+(?:[.,]\d+)?)(?:\s*([½¼¾⅓⅔])|\s+(\d+)\/(\d+))?|([½¼¾⅓⅔])|(\d+)\/(\d+))/;

/** "4 portioner" → 4, "4–6 portioner" → 4, "4" → 4; null when it starts with no number. */
export function servingsCount(servings: string | null): number | null {
  const parsed = parseNumber((servings ?? "").trim());
  return parsed && parsed.value > 0 ? parsed.value : null;
}

/** The amount the line starts with, or null when it starts with none. */
export function parseQuantity(text: string): Quantity | null {
  const start = text.trimStart();
  const first = parseNumber(start);
  if (!first) return null;

  let rest = start.slice(first.length);
  let max: number | null = null;
  const range = /^\s*[–-]\s*/.exec(rest);
  if (range) {
    const top = parseNumber(rest.slice(range[0].length));
    if (top) {
      max = top.value;
      rest = rest.slice(range[0].length + top.length);
    }
  }

  const word = /^\s+([\p{L}]+)\.?(?=\s|,|$)/u.exec(rest);
  const candidate = word?.[1].toLocaleLowerCase("sv-SE");
  if (candidate && (candidate in UNITS || isUnitPlural(candidate))) {
    return { value: first.value, max, unit: singularUnit(candidate), rest: rest.slice(word![0].length) };
  }
  return { value: first.value, max, unit: null, rest };
}

/** The line with its amount multiplied, rounded to what a kitchen measures. */
export function scaleLine(text: string, factor: number): string {
  const { amount, rest } = scaleParts(text, factor);
  return amount === null ? rest : `${amount}${rest}`;
}

/**
 * The scaled line as the amount with its unit ("1 750 g") and the rest (" nötfärs"), so a view can set the
 * amount apart. A line without an amount is all rest.
 */
export function scaleParts(text: string, factor: number): { amount: string | null; rest: string } {
  const quantity = parseQuantity(text);
  if (!quantity) return { amount: null, rest: text };
  if (factor === 1) {
    const start = text.trimStart();
    return { amount: start.slice(0, start.length - quantity.rest.length), rest: quantity.rest };
  }

  const value = round(quantity.value * factor, quantity.unit);
  const max = quantity.max === null ? null : round(quantity.max * factor, quantity.unit);
  const many = (max ?? value) > 1;
  const amount = max === null ? format(value, quantity.unit) : `${format(value, quantity.unit)}–${format(max, quantity.unit)}`;
  const unit = quantity.unit === null ? "" : ` ${many ? UNITS[quantity.unit] : quantity.unit}`;
  const inflected = quantity.unit === null ? inflect(quantity.rest, many) : quantity.rest;
  const rest = CONTAINERS.has(quantity.unit ?? "") ? inflected : scaleAside(inflected, factor);
  return { amount: `${amount}${unit}`, rest };
}

/** Units that hold a pack of a size: "1 burk krossade tomater (400 g)" means 400 g a can, whatever the count. */
const CONTAINERS = new Set(["burk", "paket", "påse", "kruka", "ask", "förpackning"]);

/** A weight or volume in parentheses after a count is the line's total ("5 potatisar (ca 500 g)"): it scales too. */
function scaleAside(rest: string, factor: number): string {
  return rest.replace(/\((ca )?(\d+(?:[.,]\d+)?) (g|kg|ml|dl|l)\)/, (_, about: string | undefined, number: string, unit: string) => {
    const value = round(Number(number.replace(",", ".")) * factor, unit);
    return `(${about ?? ""}${format(value, unit)} ${unit})`;
  });
}

/** The amount in grams, millilitres or pieces, so lines of the same food can be added up. */
export function toBaseUnit(quantity: Pick<Quantity, "value" | "unit">): { amount: number; unit: string } {
  const { value, unit } = quantity;
  switch (unit) {
    case "kg":
      return { amount: value * 1000, unit: "g" };
    case "hg":
      return { amount: value * 100, unit: "g" };
    case "l":
      return { amount: value * 1000, unit: "ml" };
    case "dl":
      return { amount: value * 100, unit: "ml" };
    case "cl":
      return { amount: value * 10, unit: "ml" };
    case "msk":
      return { amount: value * 15, unit: "ml" };
    case "tsk":
      return { amount: value * 5, unit: "ml" };
    case "krm":
      return { amount: value, unit: "ml" };
    case null:
      return { amount: value, unit: "st" };
    default:
      return { amount: value, unit };
  }
}

function parseNumber(text: string): { value: number; length: number } | null {
  const match = NUMBER.exec(text);
  if (!match) return null;
  const [whole, integer, glyph, numerator, denominator, onlyGlyph, onlyNumerator, onlyDenominator] = match;
  let value: number;
  if (onlyGlyph) value = FRACTIONS[onlyGlyph];
  else if (onlyNumerator) value = Number(onlyNumerator) / Number(onlyDenominator);
  else {
    value = Number(integer.replace(",", "."));
    if (glyph) value += FRACTIONS[glyph];
    if (numerator) value += Number(numerator) / Number(denominator);
  }
  return Number.isFinite(value) ? { value, length: whole.length } : null;
}

function isUnitPlural(word: string): boolean {
  const one = SINGULAR.get(word);
  return one !== undefined && one in UNITS;
}

function singularUnit(word: string): string {
  return word in UNITS ? word : SINGULAR.get(word)!;
}

/** Grams and millilitres to what a scale shows; spoons, dl and pieces to halves. */
function round(value: number, unit: string | null): number {
  switch (unit) {
    case "g":
    case "ml":
      if (value >= 100) return Math.round(value / 10) * 10;
      if (value >= 10) return Math.round(value / 5) * 5;
      return Math.max(1, Math.round(value));
    case "kg":
    case "l":
      return Math.max(0.1, Math.round(value * 10) / 10);
    case "hg":
    case "cl":
      return Math.max(1, Math.round(value));
    case "msk":
    case "tsk":
    case "krm":
    case "dl":
      return Math.max(0.5, Math.round(value * 2) / 2);
    default:
      // Halves of a lemon or an onion; past a handful, whole ones ("18 potatisar", not "17½").
      return value >= 4 ? Math.round(value) : Math.max(0.5, Math.round(value * 2) / 2);
  }
}

function format(value: number, unit: string | null): string {
  if (unit === "kg" || unit === "l") return value.toLocaleString("sv-SE", { maximumFractionDigits: 1 });
  const whole = Math.floor(value);
  const half = value - whole >= 0.5;
  if (half) return whole === 0 ? "½" : `${whole.toLocaleString("sv-SE")}½`;
  return whole.toLocaleString("sv-SE");
}

/** "gul lök" ↔ "gula lökar": the words before the first comma or parenthesis that the tables know. */
function inflect(rest: string, many: boolean): string {
  const [head, ...tail] = rest.split(/(?=[,(])/);
  const words = head.split(/(\s+)/).map((word) => {
    const lower = word.toLocaleLowerCase("sv-SE");
    if (many) return PLURAL.get(lower) ?? word;
    return SINGULAR.get(lower) ?? word;
  });
  return [words.join(""), ...tail].join("");
}
