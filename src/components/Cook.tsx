"use client";

import Link from "next/link";
import { useMemo, useRef } from "react";
import { useDemoMode } from "@/lib/demo/mode";
import { cookItems, type CookItem } from "@/lib/plan/cook";
import { useStorePlan } from "@/lib/plan/usePlan";
import { recipeEmoji } from "@/lib/recipes/emoji";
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

const TITLE_ID = "cook-drawer-title";

/** The basket's recipes to cook from at home, for the remembered store. */
export function CookView() {
  return <StoreRequired>{(store) => <Cook store={store} />}</StoreRequired>;
}

/**
 * The basket's recipes, each opening in the drawer to cook from. It reads only the plan, whose snapshots hold
 * the recipes: no request, so it works offline and after the week's offers have moved on.
 */
function Cook({ store }: { store: SelectedStore }) {
  const { plan } = useStorePlan(store);
  const { on: demo } = useDemoMode();
  // The week is only a fallback for a plan stored before snapshots, and only when this page load has it.
  const items = useMemo(() => cookItems(plan, loadedWeek(store, demo)), [plan, store, demo]);
  const { open, opened, closed: closeAddress } = useDrawerAddress("/matlador/laga/");
  const listRef = useRef<HTMLUListElement>(null);
  useWakeLock(open !== null);

  const closed = (id: string, byVisitor: boolean) => {
    closeAddress(byVisitor);
    listRef.current?.querySelector<HTMLElement>(`[data-recipe-id="${CSS.escape(id)}"]`)?.focus();
  };

  return (
    <section className={styles.view} aria-labelledby="cook-title">
      <h1 id="cook-title" className={styles.title} {...viewPart("laga-heading")}>
        Laga
      </h1>
      {items.length === 0 ? (
        <div className={styles.empty} data-tour="cook">
          <p>Inga recept än</p>
          <Link className={styles.primary} href="/matlador/" transitionTypes={["nav-back"]}>
            Välj matlådor
          </Link>
        </div>
      ) : (
        <ul ref={listRef} className={styles.list} aria-label="Recept att laga" data-tour="cook">
          {items.map((item) => (
            <CookCard key={item.recipeId} item={item} onOpen={opened} />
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

/** A basket recipe: its emoji, its title and how many lunchboxes it makes. The whole card is the link. */
function CookCard({ item, onOpen }: { item: CookItem; onOpen: () => void }) {
  const { recipe, recipeId, portions } = item;
  const count = `${portions} ${portions === 1 ? "matlåda" : "matlådor"}`;
  return (
    <li className={styles.card}>
      <span className={styles.thumb} aria-hidden="true">
        {recipe ? recipeEmoji(recipe) : "🍱"}
      </span>
      <div className={styles.cardBody}>
        {recipe ? (
          <Link
            className={styles.cardTitle}
            href={cookHref(recipeId)}
            scroll={false}
            onNavigate={onOpen}
            data-recipe-id={recipeId}
          >
            {recipe.title}
          </Link>
        ) : (
          <span className={`${styles.cardTitle} ${styles.muted}`}>Receptet finns inte längre</span>
        )}
        <span className={styles.facts}>{count}</span>
      </div>
    </li>
  );
}
