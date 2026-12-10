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

/**
 * The parts of a view that come in on their own steps (globals.css): its heading first, then what sits right under
 * it (its figures, search or store), then the rest of the view. Laga has no middle part, and Veckan's stacks
 * lie at the foot of the screen, so they come with the days. Each is named for its view, so the leaving
 * view's parts never pair with the arriving view's; back out, every heading takes the one name `view-heading`, so
 * the two roll through one box.
 */
export const VIEW_PARTS = {
  heading: ["start-heading", "matlador-heading", "vecka-heading", "handla-heading", "klart-heading", "laga-heading"],
  middle: [
    "start-search",
    "matlador-store",
    "matlador-mode",
    "matlador-tools",
    "vecka-costs",
    "handla-recipes",
    "handla-progress",
    "handla-total",
    "klart-costs",
    "klart-rating",
  ],
} as const;

export type ViewPart = (typeof VIEW_PARTS)[keyof typeof VIEW_PARTS][number];

/** Marks an element as one of its view's parts (`VIEW_PARTS`); globals.css names it while a view transition runs. */
export function viewPart(part: ViewPart): { "data-view-part": ViewPart } {
  return { "data-view-part": part };
}
