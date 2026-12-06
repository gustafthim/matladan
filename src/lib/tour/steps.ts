/** The views the tour knows, by their path under the base path. */
export type View = "start" | "matlador" | "vecka" | "handla" | "laga" | "klart";

/** What a component tells the tour the visitor just did (`tourEvent`). */
export type TourEvent =
  | "recipe-opened"
  | "recipe-closed"
  | "added"
  | "slot-placed"
  | "home"
  | "cart"
  | "all-done"
  | "rated";

export type StepId =
  | "store"
  | "own"
  | "lunchboxes"
  | "add"
  | "week"
  | "plan"
  | "place"
  | "fill-week"
  | "shop"
  | "mark"
  | "cost"
  | "rating"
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
  /** What the bubble says: a short sentence, or two. */
  text: string;
  /** Two choices under the sentence, left and right, when either is right. */
  hints?: readonly [Hint, Hint];
  /** Shows "Klar": only the tour's last step waits for the visitor to say so. */
  next?: boolean;
  /**
   * Moves on by itself this many milliseconds after it shows. The time stands still while the bubble is pointed
   * at or one of its buttons has the focus, as the undo bar's does.
   */
  after?: number;
  /** Doing this, or any of these, completes the step. */
  on?: TourEvent | readonly TourEvent[];
  /** Opening this view completes the step. */
  until?: View;
  /** Doing this takes the tour back to an earlier step: the drawer closed before the recipe was added. */
  back?: { on: TourEvent; to: StepId };
  /**
   * The step is skipped when this element is on the page and the step's own is not: the view is there, but
   * without what the step points at ("Fyll veckan" with every lunchbox on a day, the rating already answered).
   */
  skipWithout?: string;
  /**
   * Scrolls this element to the top of the screen once the step shows, so what the visitor taps is in sight
   * beside the bubble: Veckan's first days above the bubble over the stacks.
   */
  scrollTop?: string;
  /** Where the bubble goes when there is room on both sides; below unless said. */
  side?: "above" | "below";
  /** How the rest of the screen looks: tinted (the default), dimmed further as a spotlight, or left as it is. */
  tint?: "dim" | false;
  /**
   * The first row pointed at slides left and back, then right and back, once, to show the swipe (not under
   * reduced motion).
   */
  peek?: true;
  /** The bubble counts the list's rows, "Vara 3 av 12", from the list's progress line. */
  counter?: true;
  /** A short film above the sentence: a lunchbox dragged onto a day. */
  film?: true;
  /**
   * Captions on the list's first rows instead of a bubble (design lab D3c), one a row, typed out as the guide
   * scrolls the list past them. No tint and no ring: any card is right.
   */
  captions?: readonly string[];
}

/** "A few seconds": as long as the undo bar stays, enough to read a sentence. */
export const FEW_SECONDS = 5000;
/** "A moment". */
export const A_MOMENT = 3000;

/** The tour, in order, from the store search to cooking at home. Every step moves on by itself except the last. */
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
    id: "own",
    view: "matlador",
    targets: ["own"],
    text: "Har du egna fynd? Byt här.",
    after: FEW_SECONDS,
  },
  {
    id: "lunchboxes",
    view: "matlador",
    targets: ["recipe"],
    text: "Vilken som helst går bra. Tryck på den du vill laga.",
    captions: ["Vilken som helst går bra.", "Tryck på den du vill laga."],
    on: "recipe-opened",
    tint: false,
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
    id: "plan",
    view: "vecka",
    targets: ["calendar"],
    text: "Här planerar du veckan, om du vill. Du behöver inte fylla alla dagar.",
    after: FEW_SECONDS,
    tint: "dim",
  },
  {
    id: "place",
    view: "vecka",
    // The spotlight moves on to the stacks, with the bubble above them, under the days' first rows.
    targets: ["stacks"],
    text: "Dra en matlåda till en dag, eller tryck på den och sen på dagen.",
    film: true,
    on: "slot-placed",
    side: "above",
    scrollTop: "calendar",
    tint: "dim",
  },
  {
    id: "fill-week",
    view: "vecka",
    targets: ["fill-week"],
    text: "Tryck Fyll veckan så läggs resten ut.",
    after: A_MOMENT,
    skipWithout: "calendar",
    tint: "dim",
  },
  {
    id: "shop",
    view: "vecka",
    targets: ["tab-handla"],
    text: "Tryck Handla när du ska handla.",
    until: "handla",
  },
  {
    // Every row, one at a time: the ring is on the first row still to mark, and moves on with each mark.
    id: "mark",
    view: "handla",
    targets: ["row"],
    text: "Har du den hemma, eller lägger du den i korgen?",
    hints: [
      { way: "left", label: "Hemma", text: "det du redan har" },
      { way: "right", label: "I korgen", text: "det du lagt i korgen" },
    ],
    on: "all-done",
    counter: true,
    peek: true,
    // Where the visitor marks rows, tinted rows would look disabled.
    tint: false,
  },
  {
    id: "cost",
    view: "handla",
    targets: ["cost"],
    text: "Tryck här och se vad veckan kostade.",
    until: "klart",
  },
  {
    id: "rating",
    view: "klart",
    targets: ["rating"],
    text: "Berätta gärna hur det gick, eller hoppa över.",
    on: "rated",
    // The figures without the question: answered already this trip, or a build without the API.
    skipWithout: "boxes",
    tint: false,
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
    text: "Här hittar du recepten. Ta bort kortet när du är klar.",
    next: true,
  },
];

export const FIRST_STEP: StepId = STEPS[0].id;

/**
 * Steps a visitor may have stopped at in an earlier tour, by the step that goes on from there: the portions are
 * chosen in the drawer the "add" step points at, Veckan's one step became three, and Handla's became one.
 */
const RENAMED: Readonly<Record<string, StepId>> = {
  portions: "add",
  fill: "plan",
  home: "mark",
  cart: "mark",
  multibuy: "mark",
  all: "mark",
};

export function stepById(id: string): Step | undefined {
  const known = RENAMED[id] ?? id;
  return STEPS.find((step) => step.id === known);
}

/** Whether doing this completes the step. */
export function waitsFor(step: Step, event: TourEvent): boolean {
  return Array.isArray(step.on) ? step.on.includes(event) : step.on === event;
}

/** The view for a path ("/matlador/vecka/"), with or without the trailing slash; null for any other page. */
export function viewOf(pathname: string): View | null {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  if (path === "/") return "start";
  if (path === "/matlador/") return "matlador";
  const match = /^\/matlador\/(vecka|handla|laga|klart)\/$/.exec(path);
  return match ? (match[1] as View) : null;
}
