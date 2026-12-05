import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { VIEW_TYPES } from "@/lib/viewMoves";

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
    expect(globals).toContain(`::view-transition-old(.${type})`);
    expect(globals).toContain(`::view-transition-new(.${type})`);
  });

  it("has no rules left for a type that no navigation sends", () => {
    const styled = new Set([...globals.matchAll(/::view-transition-(?:old|new)\(\.([\w-]+)\)/g)].map(([, type]) => type));
    expect([...styled].filter((type) => !(VIEW_TYPES as readonly string[]).includes(type))).toEqual([]);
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
