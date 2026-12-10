import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { VIEW_PARTS, VIEW_TYPES } from "@/lib/viewMoves";

const src = join(import.meta.dirname, "..");
const modules = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".module.css"));
const globals = readFileSync(join(import.meta.dirname, "globals.css"), "utf8");

describe("view transitions", () => {
  // CSS Modules hash a view-transition-name ("tab-bar" became "tbBujG_tab-bar"), so the rules for it in
  // globals.css never matched and the views came in over the tab bar. Names belong in globals.css.
  it.each(modules)("names no layer in the CSS module %s", (file) => {
    expect(readFileSync(join(src, file), "utf8")).not.toMatch(/view-transition-name/);
  });

  // A type with no rules would swap the views with the browser's own cross-fade, out of step with the rest.
  it.each(VIEW_TYPES)("animates the old and the new view on %s", (type) => {
    const typed = [...globals.matchAll(/:root:active-view-transition-type\(([^)]*)\)::view-transition-(old|new)\(\*\)/g)];
    const sides = typed.filter(([, types]) => types.split(",").map((one) => one.trim()).includes(type)).map(([, , side]) => side);
    expect(sides).toContain("old");
    expect(sides).toContain("new");
  });

  // WebKit ran a class's animations on a layer that held no picture: the leaving view's class matched the arriving
  // view's group, and the old view stayed whole on top of the new one. Select by the navigation's type instead.
  it("selects no layer by its view-transition class", () => {
    expect(globals).not.toMatch(/::view-transition-(?:old|new|group|image-pair)\(\./);
  });

  // Two views are never visible at once: a blur let the old view show through the new one.
  it("blurs nothing in a view transition", () => {
    const keyframes = [...globals.matchAll(/@keyframes [\w-]+ \{[\s\S]*?\n\}/g)].map(([block]) => block);
    expect(keyframes.length).toBeGreaterThan(0);
    expect(keyframes.filter((block) => block.includes("blur("))).toEqual([]);
  });

  // Each part of a view (viewPart) is named in globals.css, or it would come in with the rest of the view.
  it.each(Object.values(VIEW_PARTS).flat())("names the view part %s", (part) => {
    expect(globals).toMatch(new RegExp(`\\[data-view-part="${part}"\\] \\{\\s+view-transition-name: ${part};`));
    expect(globals).toContain(`::view-transition-new(${part})`);
  });

  // Chromium drew an arriving glass part's backdrop filter at full strength while the part was still at opacity 0:
  // the store's pane came in as a pale block over the leaving Handla.
  it("frosts nothing behind a view part while it is a layer", () => {
    expect(globals).toMatch(
      /:root:active-view-transition-type\(nav-forward, nav-tab-next, nav-tab-prev\) \[data-view-part\] \{\s+-webkit-backdrop-filter: none;\s+backdrop-filter: none;/,
    );
  });

  // The footer sits higher on a short view: drawn with the page underneath, it showed at its new place over the
  // leaving view's cards.
  it("brings the footer with the view", () => {
    const layout = readFileSync(join(import.meta.dirname, "layout.tsx"), "utf8");
    expect(layout).toMatch(/<footer [^>]*data-page-footer/);
    expect(globals).toMatch(/\[data-page-footer\] \{\s+view-transition-name: page-footer;/);
  });
});

describe("views that come in whole", () => {
  const pages = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("page.tsx"));
  // The old recipe address renders nothing: it only sends the visitor on, and reads the query string on the server.
  const blank = ["app/matlador/recept/page.tsx"];

  // A Suspense boundary inside a ViewSlide is new on every navigation, so React shows its fallback while the view's
  // code or the cards' icons load: Veckans matlådor slid in empty, and the cards popped in once the slide was over.
  it.each(pages.filter((file) => !blank.includes(file.replaceAll("\\", "/"))))("has no Suspense in its view in %s", (file) => {
    const page = readFileSync(join(src, file), "utf8");
    if (page.includes("<ViewSlide>")) expect(page).not.toContain("<Suspense");
  });
});

describe("motion a phone can keep up with", () => {
  const sheets = [...modules.map((file) => [file, readFileSync(join(src, file), "utf8")]), ["globals.css", globals]];

  // A backdrop blur that animates is redrawn every frame. The sticky search bar did it each time it stuck or came
  // loose, mid-scroll, which an iPhone can't keep smooth: switch the blur and fade what is over it.
  it.each(sheets)("never animates a backdrop blur in %s", (_, css) => {
    expect(css).not.toMatch(/transition(?:-property)?:[^;{}]*backdrop-filter/);
  });

  // `scale: 1` is still a transform: it made a card's title link the containing block of its overlay, which shrank
  // to the title mid-tap, so a tap anywhere else on the card missed the link. No press is `none`.
  it.each(sheets)("turns the press off with none, not 1, in %s", (_, css) => {
    expect(css).not.toMatch(/--press-to:\s*1\s*;/);
  });
});
