"use client";

import { useEffect, useState } from "react";
import type { SelectedStore } from "@/lib/stores/selection";
import { tourEvent } from "@/lib/tour/useTour";
import type { Week } from "@/lib/week";
import { Drawer, DrawerMessage } from "./Drawer";
import { RecipeDetails } from "./RecipeView";
import { basketIcon, receiveInBasket } from "./TabBar";
import styles from "./RecipeView.module.css";

const TITLE_ID = "recipe-drawer-title";

interface RecipeDrawerProps {
  store: SelectedStore;
  week: Week;
  /** The recipe in the address; null closes the drawer. */
  id: string | null;
  /** After the drawer closed: `byVisitor` when they closed it (Escape, ✕ or outside), not the address. */
  onClosed: (id: string, byVisitor: boolean) => void;
}

/**
 * A recipe of the week in the drawer over the list, to choose how many lunchboxes and put them in the basket.
 * Putting them there is the drawer's job done, so it closes down into the basket on the Handla tab, which
 * takes it in and counts the lunchboxes.
 */
export function RecipeDrawer({ store, week, id, onClosed }: RecipeDrawerProps) {
  // The tour's "Tryck på en" is done when a recipe opens, and its drawer steps go back when it closes.
  useEffect(() => tourEvent(id ? "recipe-opened" : "recipe-closed"), [id]);
  // Said outside the dialog, which is gone by the time a screen reader would read a status inside it.
  const [added, setAdded] = useState("");
  const [opened, setOpened] = useState(id);
  if (id !== opened) {
    setOpened(id);
    if (id) setAdded("");
  }
  return (
    <>
      <p className={styles.visuallyHidden} role="status">
        {added}
      </p>
      <Drawer id={id} titleId={TITLE_ID} onClosed={onClosed} origin={cardOf}>
        {(shown, close) => {
          const recipe = week.recipes.find((candidate) => candidate.id === shown);
          return recipe ? (
            <RecipeDetails
              key={recipe.id}
              store={store}
              recipe={recipe}
              recipes={week.recipes}
              pantry={week.pantry}
              titleId={TITLE_ID}
              onAdded={(portions) => {
                setAdded(`${portions} ${portions === 1 ? "matlåda" : "matlådor"} i varukorgen`);
                close({ into: basketIcon, landed: receiveInBasket });
              }}
            />
          ) : (
            <DrawerMessage titleId={TITLE_ID}>Receptet finns inte bland veckans matlådor.</DrawerMessage>
          );
        }}
      </Drawer>
    </>
  );
}

/** The recipe's card in the list (WeeklyLunchboxes), which the drawer grows out of. */
function cardOf(id: string): HTMLElement | null {
  return document.querySelector(`[data-recipe-card="${CSS.escape(id)}"]`);
}
