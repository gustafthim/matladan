"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDemoMode } from "@/lib/demo/mode";
import { cookItems, type CookItem } from "@/lib/plan/cook";
import { markCooked } from "@/lib/plan/plan";
import { useStorePlan } from "@/lib/plan/usePlan";
import { cookHref } from "@/lib/recipes/href";
import type { SelectedStore } from "@/lib/stores/selection";
import { useWakeLock } from "@/lib/useWakeLock";
import { viewPart } from "@/lib/viewMoves";
import { loadedWeek } from "@/lib/week";
import styles from "./Cook.module.css";
import { Drawer, DrawerMessage } from "./Drawer";
import { CookingRecipe } from "./RecipeView";
import { StoreRequired } from "./StoreRequired";
import { useDrawerAddress } from "./useDrawerAddress";
import { RecipeCard } from "./WeeklyLunchboxes";

const TITLE_ID = "cook-drawer-title";
/** The cards drawn before the visitor scrolls: their icons load at once (DishIcon). */
const ABOVE_THE_FOLD = 4;

/** The basket's recipes to cook from at home, for the remembered store. */
export function CookView() {
  return <StoreRequired>{(store) => <Cook store={store} />}</StoreRequired>;
}

/**
 * The basket's recipes still to cook, as recipe cards that open in the drawer to cook from. It reads only the
 * plan, whose snapshots hold the recipes and whose saved prices what a lunchbox cost: no request, so it works
 * offline and after the week's offers have moved on.
 */
function Cook({ store }: { store: SelectedStore }) {
  const { plan, update } = useStorePlan(store);
  const { on: demo } = useDemoMode();
  // The week is only a fallback for a plan stored before snapshots, and only when this page load has it.
  const items = useMemo(() => cookItems(plan, loadedWeek(store, demo)), [plan, store, demo]);
  const { open, opened, closed: closeAddress } = useDrawerAddress("/matlador/laga/");
  const listRef = useRef<HTMLUListElement>(null);
  const emptyRef = useRef<HTMLAnchorElement>(null);
  // Where the focus goes once a cooked card has left: the next card, or the way to the lunchboxes.
  const focusNext = useRef<string | null>(null);
  useWakeLock(open !== null);

  useEffect(() => {
    const recipeId = focusNext.current;
    if (recipeId === null) return;
    focusNext.current = null;
    (recipeId ? cardControl(listRef.current, recipeId) : emptyRef.current)?.focus();
  });

  const closed = (id: string, byVisitor: boolean) => {
    closeAddress(byVisitor);
    cardControl(listRef.current, id)?.focus();
  };

  const cooked = (recipeId: string) => {
    const at = items.findIndex((item) => item.recipeId === recipeId);
    focusNext.current = (items[at + 1] ?? items[at - 1])?.recipeId ?? "";
    update((current) => markCooked(current, recipeId));
  };

  return (
    <section className={styles.view} aria-labelledby="cook-title">
      <h1 id="cook-title" className={styles.title} {...viewPart("laga-heading")}>
        Laga
      </h1>
      {items.length === 0 ? (
        <div className={styles.empty} data-tour="cook">
          <p>Inga recept än</p>
          <Link ref={emptyRef} className={styles.primary} href="/matlador/" transitionTypes={["nav-back"]}>
            Välj matlådor
          </Link>
        </div>
      ) : (
        <ul ref={listRef} className={styles.list} aria-label="Recept att laga">
          {items.map((item, index) => (
            <CookCard
              key={item.recipeId}
              item={item}
              first={index === 0}
              eager={index < ABOVE_THE_FOLD}
              onOpen={opened}
              onCooked={() => cooked(item.recipeId)}
            />
          ))}
        </ul>
      )}
      <Drawer id={open} titleId={TITLE_ID} onClosed={closed}>
        {(shown) => {
          const item = items.find((candidate) => candidate.recipeId === shown);
          return item?.recipe ? (
            <CookingRecipe key={shown} recipe={item.recipe} portions={item.portions} titleId={TITLE_ID} />
          ) : (
            <DrawerMessage titleId={TITLE_ID}>Receptet finns inte i varukorgen.</DrawerMessage>
          );
        }}
      </Drawer>
    </section>
  );
}

/** A card's control to focus: its "Recept", or the ✕ of a card whose recipe is gone. */
function cardControl(list: HTMLElement | null, recipeId: string): HTMLElement | null | undefined {
  return list?.querySelector<HTMLElement>(`[data-recipe-id="${CSS.escape(recipeId)}"]`);
}

interface CookCardProps {
  item: CookItem;
  /** The tour points at the first card. */
  first: boolean;
  eager: boolean;
  onOpen: () => void;
  onCooked: () => void;
}

/**
 * A basket recipe as its recipe card (K1): "Recept" opens it in the drawer, the facts say what a lunchbox cost
 * and how many to cook, and the ✕ in the corner takes it off Laga once cooked.
 */
function CookCard({ item, first, eager, onOpen, onCooked }: CookCardProps) {
  const { recipe, recipeId, portions, price } = item;
  const count = `${portions} ${portions === 1 ? "matlåda" : "matlådor"}`;
  if (!recipe) return <GoneCard recipeId={recipeId} count={count} onCooked={onCooked} />;

  return (
    <RecipeCard
      recipe={recipe}
      onOpen={onOpen}
      tour={first ? "cook" : undefined}
      eager={eager}
      href={cookHref(recipeId)}
      action="Recept"
      price={price}
      note={count}
      saleTag={false}
    >
      <CookedControl title={recipe.title} onCooked={onCooked} />
    </RecipeCard>
  );
}

/** A basket recipe the plan saved no snapshot of, when the week isn't at hand: nothing to cook from. */
function GoneCard({ recipeId, count, onCooked }: { recipeId: string; count: string; onCooked: () => void }) {
  return (
    <li className={styles.gone}>
      <p className={styles.muted}>Receptet finns inte längre</p>
      <p className={styles.muted}>{count}</p>
      <CookedControl title="receptet" recipeId={recipeId} onCooked={onCooked} />
    </li>
  );
}

/**
 * The ✕ in a card's corner, and the question it asks over the card: "Ta bort?", Ja or Avbryt. Ja is for good
 * (the visitor has cooked it), so the focus waits on Avbryt; Avbryt, or Escape, puts it back on the ✕.
 */
function CookedControl({ title, recipeId, onCooked }: { title: string; recipeId?: string; onCooked: () => void }) {
  const [asking, setAsking] = useState(false);
  const wasAsking = useRef(false);
  const removeRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (asking) cancelRef.current?.focus();
    else if (wasAsking.current) removeRef.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  if (!asking) {
    return (
      <button
        ref={removeRef}
        type="button"
        className={styles.remove}
        aria-label={`Ta bort ${title}`}
        data-recipe-id={recipeId}
        onClick={() => setAsking(true)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    );
  }

  return (
    <div
      className={styles.confirm}
      role="group"
      aria-label={`Ta bort ${title}?`}
      onKeyDown={(event) => {
        if (event.key === "Escape") setAsking(false);
      }}
    >
      <p className={styles.ask}>Ta bort?</p>
      <div className={styles.answers}>
        <button type="button" className={styles.yes} onClick={onCooked}>
          Ja
        </button>
        <button ref={cancelRef} type="button" className={styles.no} onClick={() => setAsking(false)}>
          Avbryt
        </button>
      </div>
    </div>
  );
}
