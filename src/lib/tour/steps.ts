/** The views the tour knows, by their path under the base path. */
export type View = "start" | "matlador" | "vecka" | "handla" | "laga" | "klart";

/** The views whose steps also show on a first visit, even when the tour was skipped. */
export type Intro = "handla" | "laga";

/** What a component tells the tour the visitor just did (`tourEvent`). */
export type TourEvent = "recipe-opened" | "recipe-closed" | "added" | "home" | "cart" | "all-done";

export type StepId =
  | "store"
  | "lunchboxes"
  | "portions"
  | "add"
  | "week"
  | "fill"
  | "shop"
  | "mark"
  | "multibuy"
  | "all"
  | "cost"
  | "cook-link"
  | "cook";

/** One of a step's two ways to go on, shown side by side: what the visitor does to the left, and to the right. */
export interface Hint {
  way: "left" | "right";
  /** The button's own name, such as "Hemma". */
  label: string;
  /** What goes there, a few words. */
  text: string;
}

export interface Step {
  id: StepId;
  /** The view the step shows on. */
  view: View;
  /** Names in the `data-tour` of the element to point at (one element can have several): the first found wins. */
  targets: readonly string[];
  /** One short sentence. */
  text: string;
  /** Two choices under the sentence, left and right, when either is right. */
  hints?: readonly [Hint, Hint];
  /** Shows "Nästa" (or "Klar" on a track's last step). */
  next?: boolean;
  /** Doing this, or any of these, completes the step. */
  on?: TourEvent | readonly TourEvent[];
  /**
   * Doing this on an earlier step of the same view completes those steps too: a list marked done while the tour
   * still teaches marking a row needs no more about it.
   */
  catchUp?: boolean;
  /** Opening this view completes the step. */
  until?: View;
  /** Doing this takes the tour back to an earlier step: the drawer closed before the recipe was added. */
  back?: { on: TourEvent; to: StepId };
  /** Where the bubble goes when there is room on both sides; below unless said. */
  side?: "above" | "below";
  /**
   * The bubble goes only on `side`: with no room there it hides until there is, rather than cover what the
   * visitor taps on the other side.
   */
  sideOnly?: boolean;
  /** No tint over the rest of the screen: where the visitor marks rows, tinted rows would look disabled. */
  tint?: false;
  /** The target row slides left and back, then right and back, once, to show the swipe (not under reduced motion). */
  peek?: true;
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
    text: "Tryck på en av veckans matlådor, gjorda av dina erbjudanden.",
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
    // The drawer closes once the lunchboxes are in the basket, so the tab is the way on.
    targets: ["tab-veckan"],
    text: "Tryck här och se veckan.",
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
    // Both ways at once: a first-time visitor may not have the first row at home, and either is right.
    id: "mark",
    view: "handla",
    targets: ["row"],
    text: "Tryck på en knapp, eller svep varan åt sidan.",
    hints: [
      { way: "left", label: "Hemma", text: "det du redan har" },
      { way: "right", label: "I korgen", text: "det du lagt i korgen" },
    ],
    next: true,
    on: ["home", "cart"],
    peek: true,
    tint: false,
    intro: "handla",
  },
  {
    id: "multibuy",
    view: "handla",
    // A row with a multi-buy, or the total with its price warning when the week has none.
    targets: ["multibuy", "prices"],
    text: "Erbjudanden som 3 för 10 står på raden, men kolla priset på hyllan.",
    next: true,
    tint: false,
    intro: "handla",
  },
  {
    id: "all",
    view: "handla",
    // "3 av 10 klara": what is left to mark.
    targets: ["progress"],
    text: "Markera alla varor, hemma eller i korgen, så är du klar.",
    on: "all-done",
    catchUp: true,
    // Above, over the title: below it would cover the rows to mark.
    side: "above",
    sideOnly: true,
    tint: false,
    intro: "handla",
  },
  {
    id: "cost",
    view: "handla",
    targets: ["cost"],
    text: "Tryck här och se vad veckan kostade.",
    until: "klart",
  },
  {
    id: "cook-link",
    view: "klart",
    targets: ["cook-link"],
    text: "Tryck Laga mat när du ska laga matlådorna.",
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

/** Steps that were merged into another, so a visitor who stopped at one goes on from its successor. */
const RENAMED: Readonly<Record<string, StepId>> = { home: "mark", cart: "mark" };

export function stepById(id: string): Step | undefined {
  const known = RENAMED[id] ?? id;
  return STEPS.find((step) => step.id === known);
}

/** Whether doing this completes the step. */
export function waitsFor(step: Step, event: TourEvent): boolean {
  return Array.isArray(step.on) ? step.on.includes(event) : step.on === event;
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
