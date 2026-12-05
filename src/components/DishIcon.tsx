import type { RecipeKind } from "@/lib/recipes/emoji";

const DISHES = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/images/dishes`;

/** The widths each icon is written in (scripts/icons/render.mjs): the card's 116 and 156 px, at 1x to 3x. */
export const DISH_ICON_WIDTHS = [160, 320, 480] as const;

/** The `src` and `srcSet` of a clay image by its name: a kind of dish, or `fel` (the error notice's). */
export function dishSources(name: RecipeKind | "fel"): { src: string; srcSet: string } {
  return {
    src: `${DISHES}/${name}-320.webp`,
    srcSet: DISH_ICON_WIDTHS.map((width) => `${DISHES}/${name}-${width}.webp ${width}w`).join(", "),
  };
}

/**
 * A clay icon of the dish's kind, made by scripts/icons/render.mjs: ours, not a publisher's photo. Decoration:
 * hidden from screen readers, which read the title. Lazy, since a long list has many below the fold, unless
 * `eager`: React holds a view transition for the eager images on screen (up to half a second), so the cards above
 * the fold come in with their icons instead of the icons popping in mid-slide.
 */
export function DishIcon({ kind, className, eager = false }: { kind: RecipeKind; className?: string; eager?: boolean }) {
  return (
    // A static export has no image optimiser: the files are already sized, in webp.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className}
      {...dishSources(kind)}
      sizes="(min-width: 601px) 156px, 116px"
      width={160}
      height={160}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
    />
  );
}
