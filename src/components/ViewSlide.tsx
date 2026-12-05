import { ViewTransition, type ReactNode } from "react";
import type { ViewType } from "@/lib/viewMoves";

/**
 * Which navigations animate: one of the view types gives the layers a class, which is all React needs to run the
 * transition; "none" swaps the views. The CSS (globals.css) selects by the navigation's type, not by this class:
 * WebKit matched a leaving view's class on the wrong layer.
 */
const MOVES: Record<ViewType | "default", string> = {
  "nav-forward": "nav-forward",
  "nav-back": "nav-back",
  "nav-tab-next": "nav-tab-next",
  "nav-tab-prev": "nav-tab-prev",
  default: "none",
};

/**
 * Takes a view out and brings the next one in when a navigation carries one of the view types: `nav-forward`
 * (deeper), `nav-back` (back out), or `nav-tab-next` and `nav-tab-prev` (a tab to the right or the left). The
 * CSS is in globals.css; the parts that come in on their own steps are marked with `viewPart`. Wrap each page's
 * content, not the layout: layouts never enter or exit.
 */
export function ViewSlide({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={MOVES} exit={MOVES} default="none">
      {children}
    </ViewTransition>
  );
}
