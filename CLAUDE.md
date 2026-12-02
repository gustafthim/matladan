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
| `--sky`    | `#87CEEB` | Secondary accent: hover/focus, the second decor card  |
| `--white`  | `#FFFFFF` | Page background, boxes, dropdowns                     |

- `--ink` (`#11110F`) and `--ink-muted` are for text, borders and outlines only, so text stays legible.
  Never use ink as a surface (background) colour.
- Text on yellow or sky is always ink, never white.
- No new colours or hard-coded hex values in components: use the tokens.

### Minimalism

- No helper, explanatory or marketing text. Every visible word must be needed to use the page.
- No visible form labels: name inputs with `aria-label` (and keep a short `placeholder` as the hint).
- No mock, demo or data-source notices in the UI. The only data credit is the footer line
  "Prisdata från primat.nu | Recept från Tiny Plates", which the data sources require.
- Screen-reader status messages go in a visually hidden `role="status"` element, not on screen.

### Layout

- Dropdowns, popovers and overlays are absolutely positioned and scroll on their own
  (`max-height` + `overflow-y: auto`). They must never push the page down or shift the layout.
  `tests/e2e/store-picker.spec.ts` guards this for the store search.
- Layout reference: itsasidejob.com: a big wordmark, one centred white box, decorative cards around it.

### Type and shape

- Inter Tight, weight 400/500, tight tracking (`--tracking`).
- Corner radius `--radius` (3.6px), card shadow `--shadow-card`.
- No recipe images: they belong to their publishers. Link to the recipe instead.

## Working in this repo

- Before pushing: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`.
- The Rust backend is tested in Docker (no local Rust toolchain); see README.md for the command.
- Every change goes through a PR. CI must be green. A merge to `main` deploys to production, so merge
  only when the owner says so.
- UI text is Swedish; code, comments and commit messages are English.
