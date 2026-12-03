/** A demo price, estimated to whole kronor ("≈ 27 kr"); a pinch of salt is "< 1 kr" rather than "≈ 0 kr". */
export function kronor(amount: number): string {
  if (amount < 1) return "< 1 kr";
  return `≈ ${Math.round(amount)} kr`;
}

/** A total in whole kronor, "612 kr", for sums of whole packs. */
export function wholeKronor(amount: number): string {
  return `${Math.round(amount).toLocaleString("sv-SE")} kr`;
}
