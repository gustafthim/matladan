import type { OfferRow } from "./types";

/** A multi-buy: `count` items for `total` kronor together. */
export interface MultiBuy {
  count: number;
  total: number;
  /** As the shopping list shows it: "3 för 10 kr", "2 för 105,80 kr", "3 för 2". */
  label: string;
}

/** "3 för 10", "2 st för 105,80 kr", "3 för 2", "2 för 25:-". */
const N_FOR = /(\d+)\s*(?:st\s+)?för\s+(\d+(?:[.,]\d{1,2})?)\s*(kr|:-)?/i;

/** "Köp 3 betala för 2". */
const BUY_PAY = /köp\s+(\d+)\s*(?:st)?,?\s+betala\s+(?:för\s+)?(\d+)/i;

/** Past any week's shopping: a "100 för 10" is a misread. */
const MAX_COUNT = 99;

/**
 * The offer as a multi-buy, or null when it isn't one. The chain's own text comes first: "3 för 10" is three
 * for 10 kr together, and "3 för 2" is three for the usual price of two (known only with the usual price).
 * Primat's multi-buy count and price come second. The offer price alone never says: a chain may send one
 * item's price or the bundle's.
 */
export function multiBuy(
  offer: Pick<OfferRow, "price" | "offer_label" | "multi_count" | "multi_price">,
): MultiBuy | null {
  return fromLabel(offer.offer_label, offer.price) ?? fromCount(offer.multi_count, offer.multi_price);
}

function fromLabel(label: string | null, price: number | null): MultiBuy | null {
  if (!label) return null;
  const payFor = BUY_PAY.exec(label);
  if (payFor) return payingFor(Number(payFor[1]), Number(payFor[2]), price);

  const match = N_FOR.exec(label);
  if (!match) return null;
  const [, countText, amountText, unit] = match;
  const count = Number(countText);
  const amount = Number(amountText.replace(",", "."));
  // "3 för 2": a whole number below the count, without "kr", is how many are paid for, not a price.
  if (!unit && Number.isInteger(amount) && !/[.,]/.test(amountText) && amount < count) {
    return payingFor(count, amount, price);
  }
  return bundle(count, amount);
}

/** By Primat's docs `multi_price` is per item when buying `multi_count`. */
function fromCount(count: number | null | undefined, price: number | null | undefined): MultiBuy | null {
  if (!count || !price) return null;
  return bundle(count, Math.round(count * price * 100) / 100);
}

function payingFor(count: number, paid: number, price: number | null): MultiBuy | null {
  if (price === null || price <= 0 || paid < 1 || paid >= count || !validCount(count)) return null;
  return { count, total: Math.round(paid * price * 100) / 100, label: `${count} för ${paid}` };
}

function bundle(count: number, total: number): MultiBuy | null {
  if (!validCount(count) || !(total > 0)) return null;
  return { count, total, label: `${count} för ${kronorText(total)}` };
}

function validCount(count: number): boolean {
  return Number.isInteger(count) && count >= 2 && count <= MAX_COUNT;
}

/** "10 kr", "105,80 kr": a shelf's way of writing it. */
function kronorText(amount: number): string {
  const whole = Number.isInteger(amount);
  return `${amount.toLocaleString("sv-SE", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })} kr`;
}
