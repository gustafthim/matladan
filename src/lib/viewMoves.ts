/** The navigation types a view animates on (ViewSlide, the CSS in globals.css). */
export const VIEW_TYPES = ["nav-forward", "nav-back", "nav-tab-next", "nav-tab-prev"] as const;
export type ViewType = (typeof VIEW_TYPES)[number];

/**
 * How a tap on tab `to` moves the views from tab `from`: towards its side of the bar, or, from a view that is no
 * tab (`from` is -1: Klart, deeper than Handla), back out to it.
 */
export function tabMove(from: number, to: number): ViewType {
  if (from < 0) return "nav-back";
  return to > from ? "nav-tab-next" : "nav-tab-prev";
}
