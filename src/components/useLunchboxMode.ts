"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";
import { lunchboxesHref, MODE_PARAM, modeOf, type LunchboxMode } from "@/lib/recipes/href";

/**
 * Matlådor's mode, from the address (`?lage=fynd`), so a reload or a shared link opens the same mode. A change
 * replaces the address, so Back leaves Matlådor, and slides like a tab: Mina fynd is to the right. The page's title
 * follows, from `titles`: the export's metadata knows only the first mode's. Read only in the browser (the store is
 * only known there), so the view needs no Suspense boundary.
 */
export function useLunchboxMode(titles: Readonly<Record<LunchboxMode, string>>) {
  const mode = modeOf(useSearchParams().get(MODE_PARAM));
  const router = useRouter();

  useEffect(() => {
    document.title = `${titles[mode]} | Matlådan`;
  }, [mode, titles]);

  const change = useCallback(
    (next: LunchboxMode) =>
      router.replace(lunchboxesHref(next), {
        scroll: false,
        transitionTypes: [next === "fynd" ? "nav-tab-next" : "nav-tab-prev"],
      }),
    [router],
  );

  return { mode, change };
}
