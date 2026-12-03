"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useRef } from "react";
import { RECIPE_PARAM } from "@/lib/recipes/href";

/**
 * The recipe a view's drawer shows, from the address (`?recept=`), so a recipe's link can be shared and
 * reloaded, and Back closes the drawer. Closing it goes back the step a link in the view opened, or drops the
 * parameter when the page was opened with it.
 */
export function useDrawerAddress(view: string) {
  const open = useSearchParams().get(RECIPE_PARAM);
  const router = useRouter();
  const openedHere = useRef(false);

  /** A link in the view opened the drawer: call it from the link's `onNavigate`. */
  const opened = useCallback(() => {
    openedHere.current = true;
  }, []);

  /** For the drawer's `onClosed`. */
  const closed = useCallback(
    (byVisitor: boolean) => {
      if (byVisitor && openedHere.current) router.back();
      else if (byVisitor) router.replace(view, { scroll: false });
      openedHere.current = false;
    },
    [router, view],
  );

  return { open, opened, closed };
}
