/** A demo price, estimated to whole kronor ("≈ 27 kr"); a pinch of salt is "< 1 kr" rather than "≈ 0 kr". */
export function kronor(amount: number): string {
  if (amount < 1) return "< 1 kr";
  return `≈ ${Math.round(amount)} kr`;
}
