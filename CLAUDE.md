# Matlådan

Next.js (App Router, static export) + TypeScript on GitHub Pages, with a Rust Cloudflare Worker in `api/`
as the recipe backend. See README.md for the stack, commands, data sources and secrets.

## Design

These rules must be followed for every UI change.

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

- Three views: `/` (the landing: only the store search), `/matlador/` (Veckans matlådor: search, a filter
  menu, a sort order and the recipe list) and `/matlador/recept/?id=…` (one recipe: facts, ingredients with the Primat
  offer behind each discounted one, steps, a link to the original). Picking a store remembers it and opens
  `/matlador/`; without a remembered store both `/matlador/` views send the visitor to `/`.
- Both `/matlador/` views read one load of the store's week (`src/lib/week.ts`), so opening a recipe costs no
  request. Search and filters run in the browser over the recipes the API returned.
- Every navigation between views animates: wrap each page's content in `ViewSlide` and navigate with
  `transitionTypes: ["nav-forward"]` (deeper) or `["nav-back"]` (back out). The header, footer
  and sky live in the layout and stay put. The CSS is in `globals.css`; it turns off under reduced motion.

### Minimalism

- No helper, explanatory or marketing text. Every visible word must be needed to use the page.
- No visible form labels: name inputs with `aria-label` (and keep a short `placeholder` as the hint).
- No mock or data-source notices in the UI. The only data credit is the footer line
  "Prisdata från primat.nu | Recept från Tiny Plates", which the data sources require.
- The one exception is demo mode, which the owner asked for: a "Demo" switch in the header, off by default.
  While it is on, the footer reads "Påhittad demodata", so made-up prices are never taken for real ones.
- Screen-reader status messages go in a visually hidden `role="status"` element, not on screen.

### Layout

- The landing view never scrolls, on any screen, also with the search results open. Other views may.
- Dropdowns, popovers and overlays are absolutely positioned and scroll on their own
  (`max-height` + `overflow-y: auto`). They must never push the page down or shift the layout.
  `tests/e2e/store-picker.spec.ts` guards this for the store search, `lunchboxes.spec.ts` for the filter menu.
- Phones first: inputs and selects at least 16px (iOS zooms in on smaller ones),
  `appearance: none` on search fields and selects. The `iphone` Playwright project runs every test in WebKit.
- Layout reference: itsasidejob.com: a big wordmark, one centred white box, decorative cards around it.

### Scrollbars

- Custom everywhere: a rounded pill on a transparent track. White on the sky (the page), sky blue on white
  (the search results), yellow under the pointer. `scrollbar-gutter: stable` keeps views from jumping.

### Type and shape

- Inter Tight, weight 400/500, tight tracking (`--tracking`).
- Corner radius `--radius` (3.6px), card shadow `--shadow-card`.
- No recipe images: they belong to their publishers. Link to the recipe instead.

## Working in this repo

- Before pushing: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`.
- No secret key reaches the browser: the Tiny Plates and Primat keys are Worker secrets, and the app
  asks the Worker (`/recipes`, `/stores`, `/offers`). The build only learns whether Primat is configured.
- The Rust backend is tested in Docker (no local Rust toolchain); see README.md for the command.
- Every change goes through a PR. CI must be green. A merge to `main` deploys to production, so merge
  only when the owner says so.
- UI text is Swedish; code, comments and commit messages are English.
