# Matlådan

Next.js (App Router, static export) + TypeScript on GitHub Pages, with a Rust Cloudflare Worker in `api/`
as the recipe backend. See README.md for the stack, commands, data sources and secrets.

## Design

These rules must be followed for every UI change.

They build on Apple's design guidelines, translated for the web, in the project skill
[`.claude/skills/apple-design/SKILL.md`](.claude/skills/apple-design/SKILL.md): read it before designing or
reviewing UI (motion, materials, typography, feedback, reduced motion). Where it and the rules below differ,
the rules below win: they hold the owner's choices, like the palette, Geist and `--radius`.

### Palette

Only these three colours, defined as tokens in `src/app/globals.css`:

| Token      | Value     | Use                                                   |
| ---------- | --------- | ----------------------------------------------------- |
| `--yellow` | `#FFD83D` | Primary accent: buttons, tags, highlighted cards      |
| `--sky`    | `#87CEEB` | The sky background, hover/focus                       |
| `--white`  | `#FFFFFF` | Clouds, boxes, dropdowns, the bottom of the sky       |

- `--ink` (`#11110F`) and `--ink-muted` are for text, borders and outlines only, so text stays legible.
  Never use ink as a surface (background) colour.
- Text on yellow or sky is always ink, never white.
- No new colours or hard-coded hex values in components: use the tokens.

### Background

- The background is a sky: a sky-blue-to-white gradient on `<html>` and the `Sky` component's white clouds
  drifting across it. The clouds are fixed, decorative (`aria-hidden`, no pointer events) and behind the page.
- Animate only `transform`/`translate`, and freeze the motion under `prefers-reduced-motion: reduce`.
- Surfaces on top of the sky are white or yellow, never sky blue, so they don't vanish into it.

### Views and transitions

- Five views:
  - `/`: the landing, with only the store search and the big wordmark as its `h1` (no header wordmark there).
  - `/matlador/`: Veckans matlådor, with search, a filter menu, a sort order and the recipe list. While the
    week loads it shows a skeleton of the list (`aria-busy`, a hidden "Laddar veckans matlådor" status, a
    shimmer that stops under reduced motion); a week the page load already has shows at once.
  - `/matlador/vecka/`: the week, with its cost and savings, a calendar, the basket's recipes and their
    counts, and the products several recipes share with what is left of the packs (a leftover that makes a
    few more lunchboxes of a basket recipe says how many, and adds the whole ones with a tap). The calendar
    is a week view: Monday to Sunday side by side with this week's dates, today marked, and lunch above
    dinner. Each cell shows the lunchbox's emoji and name under an invisible native select, so a phone opens
    its own picker. On a phone the week scrolls sideways and opens on today.
  - `/matlador/handla/`: the shopping list, with a checkbox per pack count and product, grouped by store
    category. Swiping a row to the right, or ticking it, puts it in the cart: it slides away, with "Ångra"
    in a floating bar for 5 seconds, into a closed "I korgen (N)" at the bottom. Swiping it to the left, or
    "Hemma" in the row's details (for keyboard and screen reader), puts it in "Hemma (N)": it is at home
    already and leaves the week's cost (`Plan.home`). In a section a swipe the other way puts the row back
    (`src/components/useSwipeRow.ts`, `src/lib/swipe.ts`). A multi-buy ("3 för 10") counts only where the
    week reaches it, or where the whole bundle costs less than the packs needed (`src/lib/offers/multibuy.ts`,
    `purchase` in `src/lib/plan/shopping.ts`); the row says which. When every row is in the cart or at home,
    "Allt klart!" (a check that draws itself) links on to the next view.
  - `/matlador/laga/`: Laga, the basket's recipes to cook at home (emoji, title, "8 matlådor"), or "Inga
    recept än" with a way to the lunchboxes. A recipe opens in the drawer to cook from (`CookingRecipe` in
    `RecipeView.tsx`): no stepper and no basket, the amounts for the basket's lunchboxes, the steps in large
    type that a tap ticks off (not saved), and the screen kept on while it is open (`src/lib/useWakeLock.ts`).
    It reads only the plan's recipe snapshots, never the week, so it works offline and after the week has
    moved on.
  - `/matlador/klart/`: what the week cost without what was at home, what the offers saved, the price per
    lunchbox and each recipe's part of the cost (`src/lib/plan/cost.ts`). An estimate from the list, not a
    receipt: exact in demo mode, the offers' alone and marked "≈" with real data.

  Picking a store remembers it and opens `/matlador/`. Without a remembered store, every `/matlador/` view
  sends the visitor to `/`.
- A recipe opens in a drawer over the list (`Drawer.tsx`, a native modal `<dialog>`; `RecipeDrawer.tsx` and
  Laga use it, with the address in `useDrawerAddress.ts`): a side panel on
  the right on a wide screen, with the list moving left beside it, and a full-height sheet from the bottom on
  a phone. It shows `RecipeDetails` (`RecipeView.tsx`): the facts, a portion stepper ("− 14 matlådor +") that
  scales every amount (`src/lib/recipes/quantity.ts`), "Lägg i varukorgen" with a quiet line under it on what
  the count leaves over of a pack (and a tap to the count that uses it up, when one is near), "Visa veckan"
  beside it once the recipe is in the basket (it takes the drawer's place in the history, so Back from the
  week goes to the list), the
  ingredients, the steps and a link to the original. The address is `/matlador/?recept=…` (`recipeHref`), so reload, shared links and
  Back/Forward work; Escape, ✕ or a tap outside close it, and focus goes back to the recipe's row. The old
  address `/matlador/recept/?id=…` replaces itself with the new one.
- Links that open a new tab use `ExternalLink.tsx`: `target="_blank" rel="noopener noreferrer"`, a new-tab
  icon and "(öppnas i ny flik)" in the name. An offer links to the product search of its chain's own site
  (`src/lib/offers/link.ts`), since Primat's rows have no URL.
- The ingredient list is made to cook from: the amount, the food and a small "Rea" tag. A line with an offer
  or a product behind it is a `<details>`. Opening it shows the pack to look for (name, brand), its price,
  the offer's last day and what the line costs (progressive disclosure). Keep the closed list that plain.
- The tab bar (`TabBar.tsx`) is Apple's tab bar, fixed at the bottom of every `/matlador/` view while a store
  is chosen (not on `/`): Matlådor, Veckan (with a badge of how many lunchboxes the basket holds), Handla and
  Laga, each an icon over an always visible label, the current one `aria-current="page"` on a yellow capsule.
  It is frosted white glass (solid white under `prefers-reduced-transparency`) over the home indicator's room.
  The tabs are a list in `TabBar.tsx`: a new view is one more entry, and a tab to the right navigates with
  `nav-forward`, one to the left with `nav-back`. The views leave room for it at the bottom
  (`shell.module.css`, `--tab-bar-height`), and the recipe drawer is in the top layer above it
  (`tabs.spec.ts` checks that it never covers content).
- The plan (basket, calendar, ticks) lives in `localStorage` per store and per mode (`src/lib/plan/`). It
  keeps a snapshot of each basket recipe (`Plan.recipes`), saved when it goes into the basket and dropped
  with it, for Laga. In demo
  mode every product has a price, so the week's cost is exact. With real data only the offers have one, so
  the totals are the offers' and are marked "≈".
- Every `/matlador/` view reads one load of the store's week (`src/lib/week.ts`), so opening a recipe, the
  week or the list costs no request. Search and filters run in the browser over the recipes the API returned.
- Next 16.5's export writes a nested page's prefetch segment under folders, while the router asks for a dotted
  name. `scripts/flatten-segments.mjs` (part of `npm run build`) writes the dotted copies. Without them, a
  navigation in WebKit can stall on an empty page.
- Every navigation between views animates: wrap each page's content in `ViewSlide` and navigate with
  `transitionTypes: ["nav-forward"]` (deeper) or `["nav-back"]` (back out). The header, footer
  and sky live in the layout and stay put. The CSS is in `globals.css`; it turns off under reduced motion.

### Minimalism

- No helper, explanatory or marketing text. Every visible word must be needed to use the page.
- No visible form labels: name inputs with `aria-label` (and keep a short `placeholder` as the hint).
- No mock or data-source notices in the UI. The only data credit is the footer line
  "Prisdata från primat.nu | Recept från Tiny Plates", which the data sources require.
- The exceptions are what the owner asked for. Demo mode: a "Demo" switch in the header, off by default.
  While it is on, the footer reads "Påhittad demodata", so made-up prices are never taken for real ones.
  And by the shopping list's total: "Kolla priset på hyllan. Kedjornas kampanjdata kan vara fel.", since
  the chains' campaign data has been seen wrong in the store.
- Screen-reader status messages go in a visually hidden `role="status"` element, not on screen.

### Layout

- The landing view never scrolls, on any screen, also with the search results open. Other views may.
- Dropdowns, popovers and overlays are absolutely positioned and scroll on their own
  (`max-height` + `overflow-y: auto`). They must never push the page down or shift the layout.
  `tests/e2e/store-picker.spec.ts` guards this for the store search, `lunchboxes.spec.ts` for the filter menu.
- Phones first: inputs and selects at least 16px (iOS zooms in on smaller ones),
  `appearance: none` on search fields and selects. The `iphone` Playwright project runs every test in WebKit.
- Search, filter and sort sit in a sticky bar above the results (Apple's floating chrome): once stuck it
  turns into frosted white glass (`backdrop-filter`) that the cards scroll under, with a soft fade
  instead of a line at its edge, and solid white under `prefers-reduced-transparency`.
- Layout reference: itsasidejob.com: a big wordmark, one centred white box, decorative cards around it.

### Scrollbars

- Custom everywhere: a rounded pill on a transparent track. White on the sky (the page), sky blue on white
  (the search results), yellow under the pointer. `scrollbar-gutter: stable` keeps views from jumping.

### Type and shape

- Geist (`next/font`). Weight builds the hierarchy: 400 for text, 500 for controls and card titles, 600 for
  view titles and the wordmark.
- Tracking by size, never one value for all: `--tracking-display` on big titles, `--tracking-title` on
  card titles, `--tracking` (near zero) on text. Tight line height on big titles, 1.45 on text.
- Corner radius `--radius` (3.6px), card shadow `--shadow-card`.
- No recipe images: they belong to their publishers. Link to the recipe instead. A card shows an emoji for
  the dish's main ingredient (`src/lib/recipes/emoji.ts`), drawn by the visitor's own system.
- Recipe cards stay minimal: the emoji, the title and one line of facts (price, time, "N på rea", and
  "använder din rest av …" when the basket leaves something it would use; the leftover logic is
  `src/lib/plan/leftovers.ts`). The whole card is the link, and it gives under the finger at once.
  Everything else belongs in the recipe drawer.

## Working in this repo

- Before pushing: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`.
- No secret key reaches the browser: the Tiny Plates and Primat keys are Worker secrets, and the app
  asks the Worker (`/recipes`, `/stores`, `/offers`). The build only learns whether Primat is configured.
- The Rust backend is tested in Docker (no local Rust toolchain); see README.md for the command.
- Every change goes through a PR. CI must be green. A merge to `main` deploys to production, so merge
  only when the owner says so.
- UI text is Swedish; code, comments and commit messages are English.
