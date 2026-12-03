"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { SelectedStore } from "@/lib/stores/selection";
import type { Week } from "@/lib/week";
import styles from "./RecipeDrawer.module.css";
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

/**
 * A recipe of the week in a modal drawer over the list: a side panel on a wide screen, a full-height sheet
 * on a phone. The native dialog moves focus in, keeps it there and closes on Escape. The address opens and
 * closes it, so a reload, a shared link and Back and Forward all show the same.
 */
export function RecipeDrawer({ store, week, id, onClosed }: RecipeDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closingForAddress = useRef(false);
  const pressedOutside = useRef(false);
  // The last recipe stays in the drawer while it slides out.
  const [shown, setShown] = useState(id);
  if (id && id !== shown) setShown(id);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (id && !dialog.open) {
      dialog.showModal();
      // The title, not the close button: a tap shouldn't light up a focus ring, and a screen reader starts
      // with the recipe's name. The title is in the DOM already, because `shown` updates in render.
      dialog.querySelector<HTMLElement>(`#${TITLE_ID}`)?.focus();
    }
    if (!id && dialog.open) {
      closingForAddress.current = true;
      dialog.close();
    }
  }, [id]);

  const close = () => dialogRef.current?.close();
  const handleClose = () => {
    const byVisitor = !closingForAddress.current;
    closingForAddress.current = false;
    if (shown) onClosed(shown, byVisitor);
  };
  // A tap on the backdrop lands on the dialog itself; the drawer's content fills it everywhere else.
  const pressed = (event: PointerEvent<HTMLDialogElement>) => {
    pressedOutside.current = event.target === event.currentTarget;
  };
  const released = (event: PointerEvent<HTMLDialogElement>) => {
    if (pressedOutside.current && event.target === event.currentTarget) close();
    pressedOutside.current = false;
  };

  const recipe = week.recipes.find((candidate) => candidate.id === shown);
  return (
    <dialog
      ref={dialogRef}
      className={styles.drawer}
      aria-labelledby={TITLE_ID}
      onClose={handleClose}
      onPointerDown={pressed}
      onPointerUp={released}
    >
      <div className={styles.content}>
        <div className={styles.bar}>
          <button type="button" className={styles.close} aria-label="Stäng" onClick={close}>
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
        {recipe ? (
          <RecipeDetails
            key={recipe.id}
            store={store}
            recipe={recipe}
            recipes={week.recipes}
            pantry={week.pantry}
            titleId={TITLE_ID}
          />
        ) : (
          <p id={TITLE_ID} className={styles.missing}>
            Receptet finns inte bland veckans matlådor.
          </p>
        )}
      </div>
    </dialog>
  );
}
