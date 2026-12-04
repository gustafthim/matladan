import { ViewTransition, type ReactNode } from "react";

const SLIDE = { "nav-tab": "nav-tab", "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" };

/**
 * Takes a view out and brings the next one in when a navigation carries `nav-tab` (a tab switch), `nav-forward`
 * or `nav-back` (the CSS is in globals.css). Wrap each page's content, not the layout: layouts never enter or exit.
 */
export function ViewSlide({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={SLIDE} exit={SLIDE} default="none">
      {children}
    </ViewTransition>
  );
}
