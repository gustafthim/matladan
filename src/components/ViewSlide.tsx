import { ViewTransition, type ReactNode } from "react";
import type { ViewType } from "@/lib/viewMoves";

/** Each type is its own class on the transition's layers. */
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
 * CSS is in globals.css. Wrap each page's content, not the layout: layouts never enter or exit.
 */
export function ViewSlide({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={MOVES} exit={MOVES} default="none">
      {children}
    </ViewTransition>
  );
}
