import type { RecipeKind } from "@/lib/recipes/emoji";

/** Line drawings, one per family of dishes, on a 64 × 64 grid, stroked in the card's text colour. */
const DRAWINGS = {
  fish: (
    <>
      <path d="M16 32c7-10 17-14 28-12 7 1.3 12 5.5 14 12-2 6.5-7 10.7-14 12-11 2-21-2-28-12Z" />
      <path d="M16 32 5 23v18l11-9Z" />
      <path d="M38 22.5c2.6 6 2.6 13 0 19" />
      <circle cx="49" cy="29.5" r="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  shrimp: (
    <>
      <path d="M44 14C29 13 16 23 16 37c0 9 6 15 14 15h4" />
      <path d="M44 25c-9 0-17 6-17 14 0 4 3 7 7 7" />
      <path d="M44 14v11M35 15.5l-1 10.5M27 19.5l1.5 9M21 26l4.5 6.5M17.5 34l7.5 3" />
      <path d="M34 52l7 6M34 52l8-1M34 46v6" />
      <path d="M44 14c5-4 9-8 10-12M44 14c6-1.5 11-.5 15 2.5" />
      <circle cx="40.5" cy="19" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  broccoli: (
    <>
      <path d="M21 36a8 8 0 0 1 1-15 9.5 9.5 0 0 1 18-3 8 8 0 0 1 9 11 7 7 0 0 1-3 7Z" />
      <path d="M27 36l2.5 20h7L39 36" />
      <path d="M33 36v-6M33 46l-4-6M33 44l4-5" />
    </>
  ),
  drumstick: (
    <>
      <path d="M42 10c-10-3-22 3-25 13-2.5 9 3.5 17 12.5 17 6 0 10-3 13.5-7 6-6.5 7-19-1-23Z" />
      <path d="M30 40 20 50" />
      <circle cx="16.5" cy="53.5" r="4" />
      <circle cx="21.5" cy="58" r="3" />
      <path d="M27 20c3-4 8-6 12-5" />
    </>
  ),
  steak: (
    <>
      <path d="M12 31c0-10 11-17 23-17 11 0 19 6 19 15 0 11-9 21-23 21-12 0-19-8-19-19Z" />
      <circle cx="38" cy="29" r="5" />
      <path d="M19 33c3 5 8 8 14 8M22 24c3-3 7-4 11-4" />
    </>
  ),
  bowl: (
    <>
      <path d="M9 33h46c0 12-10 21-23 21S9 45 9 33Z" />
      <path d="M24 54h16" />
      <path d="M23 25c-2.5-3 2.5-5 0-9M32 25c-2.5-3 2.5-5 0-9M41 25c-2.5-3 2.5-5 0-9" />
    </>
  ),
};

/** The drawing for each kind of dish: a steaming bowl for those that have none of their own yet. */
const DRAWING_BY_KIND: Record<RecipeKind, keyof typeof DRAWINGS> = {
  fisk: "fish",
  skaldjur: "shrimp",
  kyckling: "drumstick",
  kott: "steak",
  baljvaxter: "broccoli",
  sallad: "broccoli",
  gront: "broccoli",
  agg: "bowl",
  pasta: "bowl",
  gryta: "bowl",
  streetfood: "bowl",
  ris: "bowl",
  ovrigt: "bowl",
};

/** A line drawing of the dish's kind, as decoration: hidden from screen readers, which read the title. */
export function DishDrawing({ kind, className }: { kind: RecipeKind; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {DRAWINGS[DRAWING_BY_KIND[kind]]}
    </svg>
  );
}
