/** The views the tour knows, by their path under the base path. */
export type View = "start" | "matlador" | "vecka" | "handla" | "laga" | "klart";

/** The views whose steps also show on a first visit, even when the tour was skipped. */
export type Intro = "handla" | "laga";

/** What a component tells the tour the visitor just did (`tourEvent`). */
export type TourEvent = "recipe-opened" | "recipe-closed" | "added" | "home" | "cart";

export type StepId =
  | "store"
  | "lunchboxes"
  | "portions"
  | "add"
  | "week"
  | "fill"
  | "shop"
  | "home"
  | "cart"
  | "multibuy"
  | "cook-tab"
  | "cook";

export interface Step {
  id: StepId;
  /** The view the step shows on. */
  view: View;
  /** Names in the `data-tour` of the element to point at (one element can have several): the first found wins. */
  targets: readonly string[];
  /** One short sentence. */
  text: string;
  /** Shows "Nästa" (or "Klar" on a track's last step). */
  next?: boolean;
  /** Doing this completes the step. */
  on?: TourEvent;
  /** Opening this view completes the step. */
  until?: View;
  /** Doing this takes the tour back to an earlier step: the drawer closed before the recipe was added. */
  back?: { on: TourEvent; to: StepId };
  /** Where the bubble goes when there is room on both sides; below unless said. */
  side?: "above" | "below";
  /** The target row slides this way once and back, to show the swipe (not under reduced motion). */
  peek?: "left" | "right";
  /** The step is also part of a view's first-visit intro. */
  intro?: Intro;
}

/** The tour, in order, one sentence a step, from the store search to cooking at home. */
export const STEPS: readonly Step[] = [
  {
    id: "store",
    view: "start",
    targets: ["store-search"],
    text: "Sök på din butik.",
    until: "matlador",
    // Below would cover the search results.
    side: "above",
  },
  {
    id: "lunchboxes",
    view: "matlador",
    targets: ["recipe"],
    text: "Det här är veckans matlådor från dina erbjudanden. Tryck på en.",
    on: "recipe-opened",
  },
  {
    id: "portions",
    view: "matlador",
    targets: ["portions"],
    text: "Välj hur många matlådor.",
    next: true,
    back: { on: "recipe-closed", to: "lunchboxes" },
  },
  {
    id: "add",
    view: "matlador",
    targets: ["add"],
    text: "Lägg i varukorgen.",
    on: "added",
    back: { on: "recipe-closed", to: "lunchboxes" },
  },
  {
    id: "week",
    view: "matlador",
    // "Visa veckan" in the drawer, or the tab once the drawer is closed.
    targets: ["week-link", "tab-veckan"],
    text: "Här är veckan. Tryck för att se den.",
    until: "vecka",
  },
  {
    id: "fill",
    view: "vecka",
    targets: ["calendar"],
    text: "Lägg matlådorna på dagar, eller tryck Fyll veckan.",
    next: true,
  },
  {
    id: "shop",
    view: "vecka",
    targets: ["tab-handla"],
    text: "Tryck Handla när du ska handla.",
    until: "handla",
  },
  {
    id: "home",
    view: "handla",
    targets: ["row"],
    text: "Innan du går: svep åt vänster på det du redan har hemma, eller tryck på pilen och Hemma.",
    next: true,
    on: "home",
    peek: "left",
    intro: "handla",
  },
  {
    id: "cart",
    view: "handla",
    targets: ["row"],
    text: "I butiken: svep åt höger när varan ligger i korgen.",
    next: true,
    on: "cart",
    peek: "right",
    intro: "handla",
  },
  {
    id: "multibuy",
    view: "handla",
    // A row with a multi-buy, or the total with its price warning when the week has none.
    targets: ["multibuy", "prices"],
    text: "Gäller ett erbjudande flera, till exempel 3 för 10, står det på raden. Kolla priset på hyllan.",
    next: true,
    intro: "handla",
  },
  {
    id: "cook-tab",
    view: "handla",
    targets: ["tab-laga"],
    text: "Tryck Laga när du ska laga mat.",
    next: true,
    until: "laga",
  },
  {
    id: "cook",
    view: "laga",
    targets: ["cook"],
    text: "Hemma hittar du recepten här.",
    next: true,
    intro: "laga",
  },
];

export const FIRST_STEP: StepId = STEPS[0].id;

export function stepById(id: string): Step | undefined {
  return STEPS.find((step) => step.id === id);
}

/** The steps of a view's first-visit intro, in order. */
export function introSteps(intro: Intro): Step[] {
  return STEPS.filter((step) => step.intro === intro);
}

/** The intro a view shows on its first visit, if it has one. */
export function introOf(view: View): Intro | null {
  return view === "handla" || view === "laga" ? view : null;
}

/** The view for a path ("/matlador/vecka/"), with or without the trailing slash; null for any other page. */
export function viewOf(pathname: string): View | null {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  if (path === "/") return "start";
  if (path === "/matlador/") return "matlador";
  const match = /^\/matlador\/(vecka|handla|laga|klart)\/$/.exec(path);
  return match ? (match[1] as View) : null;
}
