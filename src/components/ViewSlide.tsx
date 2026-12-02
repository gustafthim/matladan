import { ViewTransition, type ReactNode } from "react";

const SLIDE = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" };

/**
 * Slides a view out and the next one in when a navigation carries `nav-forward` or `nav-back`
 * (the CSS is in globals.css). Wrap each page's content, not the layout: layouts never enter or exit.
 */
export function ViewSlide({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={SLIDE} exit={SLIDE} default="none">
      {children}
    </ViewTransition>
  );
}
