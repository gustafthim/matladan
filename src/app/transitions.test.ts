import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(import.meta.dirname, "..");
const modules = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".module.css"));

describe("view transitions", () => {
  // CSS Modules hash a view-transition-name ("tab-bar" became "tbBujG_tab-bar"), so the rules for it in
  // globals.css never matched and the views came in over the tab bar. Names belong in globals.css.
  it.each(modules)("names no layer in the CSS module %s", (file) => {
    expect(readFileSync(join(src, file), "utf8")).not.toMatch(/view-transition-name/);
  });
});
