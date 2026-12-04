"use client";

import { useEffect } from "react";
import type { SelectedStore } from "@/lib/stores/selection";
import { tourEvent } from "@/lib/tour/useTour";
import type { Week } from "@/lib/week";
import { Drawer, DrawerMessage } from "./Drawer";
import { RecipeDetails } from "./RecipeView";

const TITLE_ID = "recipe-drawer-title";

interface RecipeDrawerProps {
  store: SelectedStore;
  week: Week;
  /** The recipe in the address; null closes the drawer. */
  id: string | null;
  /** After the drawer closed: `byVisitor` when they closed it (Escape, ✕ or outside), not the address. */
  onClosed: (id: string, byVisitor: boolean) => void;
}

/** A recipe of the week in the drawer over the list, to choose how many lunchboxes and put it in the basket. */
export function RecipeDrawer({ store, week, id, onClosed }: RecipeDrawerProps) {
  // The tour's "Tryck på en" is done when a recipe opens, and its drawer steps go back when it closes.
  useEffect(() => tourEvent(id ? "recipe-opened" : "recipe-closed"), [id]);
  return (
    <Drawer id={id} titleId={TITLE_ID} onClosed={onClosed} origin={cardOf}>
      {(shown) => {
        const recipe = week.recipes.find((candidate) => candidate.id === shown);
        return recipe ? (
          <RecipeDetails
            key={recipe.id}
            store={store}
            recipe={recipe}
            recipes={week.recipes}
            pantry={week.pantry}
            titleId={TITLE_ID}
          />
        ) : (
          <DrawerMessage titleId={TITLE_ID}>Receptet finns inte bland veckans matlådor.</DrawerMessage>
        );
      }}
    </Drawer>
  );
}

/** The recipe's card in the list (WeeklyLunchboxes), which the drawer grows out of. */
function cardOf(id: string): HTMLElement | null {
  return document.querySelector(`[data-recipe-card="${CSS.escape(id)}"]`);
}
