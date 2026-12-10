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

A warm table: cream plates and an espresso ink on dark wood, with one tomato accent. The visitor may be 60,
so contrast comes before looks. Only these tokens, defined in `src/app/globals.css`:

| Token          | Value     | Use                                                                 |
| -------------- | --------- | ------------------------------------------------------------------- |
| `--cream`      | `#FFF1DE` | Cards, glass, the wordmark and view titles on the wood              |
| `--ink`        | `#1A120B` | Text on cream, glass and tomato; borders; shadows                   |
| `--tomato`     | `#D9531E` | The one accent: primary buttons, the current tab, tags, focus rings |
| `--oat`        | `#B9A68C` | Small labels on the wood, chip borders, the "Hemma" swipe, scrollbars |
| `--wood`       | `#2B1A10` | The table where the photo doesn't reach (and while it loads)        |
| `--veil`       | `#2C2723` | The veil darkening the table photo: a lighter, warm black than ink  |
| `--ink-muted`  | `#6B5743` | Secondary text on cream (oat darkened until it passes AA)           |

Mixes of them, also tokens: `--ink-soft` (secondary text on thin glass), `--line` (separators),
`--cream-shade` (quiet buttons, hover, thumbs), `--sheen` (the one white: glass's top highlight), `--tint`
(the tour's light dimming around the element it points at) and `--tint-dim` (its darker spotlight on Veckan).

- Text on tomato is ink, never cream (cream on tomato is 3.6:1).
- Every text pair passes WCAG AA (4.5:1; 3:1 for big text and controls). `src/app/palette.test.ts` checks
  the pairs from the tokens in `globals.css`: add a line there when you put text on a new surface.
- No new colours or hard-coded hex values in components: use the tokens.

### Background

- The background is a dining table seen from above (`Table.tsx`): one photo, fixed behind the page,
  decorative (`aria-hidden`, `alt=""`). On `/` it is sharp under a light veil, darker only towards the edges,
  and the wordmark and its label each have a soft, blurred shade right behind them (`page.module.css`,
  `StorePicker.module.css`), so cream type keeps its contrast over a white plate while the photo stays bright;
  on every other view it is the same table heavily blurred and darker, so cards and cream titles sit on a calm
  surface. The blurred twin is a tiny 240px file the browser scales up; the sharp photo loads only once the
  landing is shown, with `fetchpriority="high"` there.
- The files come from `scripts/images.mjs` (sharp): a portrait and a landscape crop at 640, 1080, 1600 and
  2400px wide as webp, each under about 250 kB, with the warm grade and vignette baked in, served with
  `<picture>` and `srcset` under the base path. Never commit the source photo; credit is in
  `public/images/CREDITS.md`. `tests/e2e/table.spec.ts` checks that every image comes from the site itself
  and the table is hidden from screen readers.
- No decoration on top of the table: no clouds, cards or grain. The photo is the decoration. The one
  exception is the landing's notes (below, Views), which the owner chose in the design lab.

### Glass

Apple's materials, in cream: `backdrop-filter: var(--glass-filter)` (blur and saturate), a thin light edge
(`--glass-border`) and `--glass-shadow` (a specular top line in `--sheen`, an inner shadow, a soft shadow on
the table).

- Thin glass (`--glass`, 80% cream) only for big controls over the photo: the landing search.
- Thick glass (`--glass-thick`, 94% cream) for everything that holds lists or small text: the search
  results, the filter menu, every select's list, the stuck search bar, the tab bar, the undo bar, the Demo
  switch. Muted text
  on glass is `--ink-soft` or `--ink-muted` on thick glass only, since thin glass without blur fails AA.
- The drawer is `--cream-shade` glass over an espresso backdrop; on a phone it is solid.
- Every select's list is styled in one place, `Picker.module.css`, with customizable select
  (`appearance: base-select`, Chromium 135 and Safari 27): thick glass, rows of at least 48px with an emoji
  tile, the title and a muted note ("3 kvar", "Slut"), hover in `--cream-shade` and a tomato check at the end
  of the chosen row. Give a select `pickerClass` and its options `PickerChoice` (`Picker.tsx`). A browser
  without it shows its own list with each option's plain text ("🥩 Fläskfiléwok · 3 kvar"), so an option must
  read as text too.
- Under `prefers-reduced-transparency: reduce` or `prefers-contrast: more` the glass tokens turn solid cream
  in one place (`globals.css`), and more contrast also gives glass an ink edge. Windows WebKit draws no
  blur: judge glass in Chromium or on a real iPhone.

### Views and transitions

- Five views:
  - `/`: the landing, with only the store search and the big wordmark as its `h1` (no header wordmark there).
    The search's hint types itself, so a visitor sees what to type: it deletes "t.ex. Uppsala eller Willys"
    back to "t.ex. " and types a city and a chain by turns (`src/lib/stores/placeholder.ts`; the demo's own
    in demo mode, and every example must find stores), calmly (80 ms a letter, 1.6 s on the word, deleted
    faster), on one timer that waits while the tab is hidden (`src/lib/typing.ts`,
    `src/lib/useTypingPlaceholder.ts`). It stops for good on that visit once the field has focus or text, and
    never starts under reduced motion. The typing is an `aria-hidden` overlay laid exactly over the
    placeholder; the `placeholder` attribute stays static, so a screen reader hears one stable hint.
    Around the wordmark and the search lie three notes, as if dropped on the table (`DishNotes.tsx`, idea E3
    from the design lab): a question about what may be cheap and a dish for it ("Fisk på rea? → Laxsoppa"),
    cream or tomato slips with ink text, a small icon, a slight tilt. Never a price or a product, so the
    landing promises nothing the visitor's store may not have (`src/lib/landing/dishes.ts`;
    `rotation.test.ts` checks for prices). One note changes at a time, at an uneven pace around 5.5 s,
    leaving and coming in with a drop, a pop or a slide (`src/lib/landing/rotation.ts`). They hold while the
    search has the focus and wait while the tab is hidden; a pause button beside the Demo switch, on the
    landing only, stops them (WCAG 2.2.2). Under reduced motion the first three just lie there and the
    button is gone. They are for the eye only (`aria-hidden`, no pointer events), lie under the search's
    results, never on the wordmark, the search, the header or the footer at any size (`dish-notes.spec.ts`),
    two on a short phone and none on a landscape one.
  - `/matlador/`: Matlådor. Under the heading the store is a pane of glass with a chevron ("Willys …, byt
    butik"), which goes back to the store picker, and a segmented control, "Recept från": "Veckans erbjudanden |
    Mina fynd" (`Segmented.tsx`, native radios, the chosen one tomato; `data-tour="own"`). The mode is in the
    address (`?lage=fynd`, `useLunchboxMode.ts`): a change replaces it, so Back leaves Matlådor, and what is under
    the control slides like a tab switch (a `ViewSlide` keyed by the mode). The heading and the page's title
    follow: "Veckans matlådor" or "Mina fynd".
    - Veckans erbjudanden: search, a filter menu, a sort order and the recipe list. While the week loads it shows
      a skeleton of the list (`aria-busy`, a hidden "Laddar veckans matlådor" status, a shimmer that stops under
      reduced motion); a week the page load already has shows at once.
    - Mina fynd (`OwnItems.tsx`, `src/lib/own/`): recipes for items the visitor found, such as the store's
      clearance shelf. Top to bottom: a field with "Lägg till" where the search was (one item at a time, at most
      10, then "Högst 10 varor"; no suggestions), the items as chips ("Ta bort X"), "Någon av varorna | Alla
      varor", the switch "Ta med veckans erbjudanden", "Visa recept", then the same filter, sort and cards.
      - Nothing is fetched until "Visa recept": one request of at most 20 names, the items first, then the
        week's offers in the pantry's order when the switch is on (`ownQuery`). What shows stays until the next
        press; the button is gone with no items, quiet cream (`aria-disabled`) while the results are for the
        items and switch as they are, and tomato once they change. A reload or a shared link shows the items and
        the button only. "Någon av varorna | Alla varor" narrows the results at once, with no request.
      - The answer is told apart in the browser (`ownRecipe`, no Worker change): `ownItems` names the items a
        recipe uses ("Använder: lax, grädde" on the card), `onSale` keeps only the offers, and a line on offer
        is marked word for word even when the search didn't send it, so "Rea" and "N på rea" mean what they mean
        in Veckans erbjudanden. What only the visitor's items cover is at home: neither on offer nor to buy, so
        "Varor att köpa" leaves it out. Recipes that use none of the items are left out; "Bäst matchning" puts
        the most items first, then Veckans erbjudanden's order (`byOwnItems`).
      - Opened directly it loads the store's offers only (`loadPantry`), never a search of the week's recipes.
      - The items, the toggle and the switch are one list for every store, in localStorage
        (`matladan:fynd:v1`); the first time "Någon av varorna" and the switch on.
      - A recipe from Mina fynd in the basket counts in Veckan, Handla and Klart (`useBasketWeek`,
        `withOwnRecipes`), and Veckan opens it in Mina fynd's drawer (`?lage=fynd&recept=…`).
  - `/matlador/vecka/`: "Planera veckan" (the design lab's E5): the week's cost and savings, the planner,
    the basket's recipes with their counts, and the way on to Handla.
    - The cost is one cream line on the table, like Handla's total, so the first days show above the stacks on
      a phone's first screen: "693 kr · sparar 198 kr · 43 kr/matlåda" in demo mode, "Reavarorna ≈ 104 kr ·
      sparar ≈ 40 kr" with real data. It is a `dl` whose names a screen reader hears in full ("Veckan kostar",
      "Per matlåda") while the eye gets the short line; `plan.spec.ts` checks that a day shows on the iPhone.
    - The planner (`WeekPlanner.tsx`) lists the days as cream rows, Monday first, with this week's dates and
      today's on tomato. Lunch and dinner sit side by side; an empty slot is a lunchbox with a plus.
    - Under the days, the basket's lunchboxes lie in stacks on a sheet of thick glass that stays at the bottom
      of the screen, above the tab bar, while the days scroll. On a phone the stacks are smaller, so the sheet
      stays low. A stack has its recipe card's tone
      (`cardTone`, `src/lib/recipes/tone.ts`) and one edge per lunchbox left, two at most (`stackEdges`,
      `src/lib/plan/placing.ts`). The card shows no "N kvar" (the owner's call: the edges and the count above the
      days say enough). With none left it says "Slut" and can't be chosen.
    - A tap on a stack chooses it: the line above the stacks says "Laxsoppa vald · tryck en tom ruta" and the
      empty slots turn tomato. A tap on a slot puts a lunchbox there. The stack stays chosen while it has
      lunchboxes left; a second tap on it, or Escape, lets go.
    - A held stack drags onto a slot (`useDragToSlot.ts`): on touch after 350ms, so a swipe still scrolls the
      page; with a mouse at once. Near the top of the screen, or near the sheet once the lunchbox has been up
      among the days, the week scrolls under the drag: lifted off the stacks, a finger crosses the sheet's edge
      on its way up, and the week ran away from it.
    - A filled slot takes the new lunchbox, and the old one goes back to its stack. A placed lunchbox comes off
      with its ✕ (the focus stays on the slot), or dragged back onto the stacks.
    - "Dra" marks the first stack until a lunchbox is on a day.
    - A screen reader hears the stacks as toggle buttons ("Laxsoppa 4 kvar") and the slots as buttons
      ("Måndag lunch, tom"). A focused slot stops above the sheet and the tab bar (`scroll-margin-bottom`).
  - `/matlador/handla/`: the shopping list, a row per pack count and product, grouped by store category.
    Above it, the basket's recipes folded into one card, "3 recept · 12 matlådor" (`BasketRecipes`): open,
    each recipe with its lunchboxes and a quiet "Ta bort" ("Ta bort Linssoppa" to a screen reader), for a
    visitor who changes their mind in the store. It goes with "Ångra" in the same floating bar as the rows'
    (below), and the focus moves to the next recipe's "Ta bort", or the title when none is left.
    Under each row's text, on a line of its own so a long name never crowds them, are two big labelled
    buttons with icons: "Hemma" (a house) and "I korgen" (a basket), quiet cream-shade with an ink-muted rim,
    at least 48px tall, named with the product for a screen reader ("Fetaost: hemma"). No checkbox: the
    buttons are the controls, and the chevron opens the row's details. "I korgen", or a swipe to the right,
    puts the row in the cart: it slides away, with "Ångra" in a floating bar for 5 seconds, into a closed
    "I korgen (N)" at the bottom. "Hemma", or a swipe to the left, puts it in "Hemma (N)": it is at home
    already and leaves the week's cost (`Plan.home`). In a section each row has "Tillbaka till listan", as
    does a swipe the other way, and with two rows or more "Alla tillbaka till listan" puts the whole section
    back at once (`placeRows` in `src/lib/plan/plan.ts`), with no question first but an "Ångra" that puts
    them back where they were. A row leaving with the focus hands it to the same button on the next row, and
    an undo focuses what it brought back (`src/components/useSwipeRow.ts`, `src/lib/swipe.ts`). Rows clip
    with `overflow: clip`, never `hidden`: a hidden overflow is a scroll container, and a focus inside a row
    still sliding in once scrolled it sideways for good. A multi-buy ("3 för 10") counts only where the
    week reaches it, or where the whole bundle costs less than the packs needed (`src/lib/offers/multibuy.ts`,
    `purchase` in `src/lib/plan/shopping.ts`); the row says which. When every row is in the cart or at home,
    "Allt klart!" (a check that draws itself) links on to the next view.
  - `/matlador/laga/`: Laga, the basket's recipes still to cook as recipe cards (K1's `RecipeCard`, without
    "N på rea"), or "Inga recept än" with a way to the lunchboxes.
    - A card says what a lunchbox cost without what was at home ("40 min · 35 kr/matlåda", "≈" with real
      data) and how many to cook ("8 matlådor"). The price is the one saved on the basket when the shopping
      list was all done (`Plan.prices`, `lunchboxPrices` in `src/lib/plan/cost.ts`, saved again each time
      Handla is done); "Pris saknas" when none was, as in a basket from before.
    - "Recept" opens the recipe in the drawer to cook from (`CookingRecipe` in `RecipeView.tsx`): no stepper
      and no basket, the amounts for the basket's lunchboxes, the steps in large type that a tap ticks off
      (not saved), and the screen kept on while it is open (`src/lib/useWakeLock.ts`).
    - The ✕ in a card's corner asks "Ta bort?" over the card, the focus on Avbryt. Ja takes the card off Laga
      for good, as cooked (`Plan.cooked`, `markCooked`): the basket, Veckan, Handla and Klart keep it. The
      focus goes on to the next card, or to "Välj matlådor". Avbryt or Escape puts it back on the ✕.
    - It reads only the plan (snapshots, prices, what was cooked), never the week, so it works offline and
      after the week has moved on.
  - `/matlador/klart/`: what the week cost without what was at home, what the offers saved, the price per
    lunchbox and each recipe's part of the cost (`src/lib/plan/cost.ts`). An estimate from the list, not a
    receipt: exact in demo mode, the offers' alone and marked "≈" with real data. Above the figures a speech
    bubble asks "Hur gick handlingen?" (`Feedback.tsx`, the design lab's B3 and F4), its tail at the developer
    leaning in from the right (`public/images/utvecklare.svg`, decoration, past the screen's edge on a phone):
    Dåligt, Okej and Bra as a native `radiogroup` "Betyg" (52px, tomato when chosen; 1, 3 and 5 on the Worker's
    scale) and "Hoppa över". After Dåligt or Okej a comment field asks "Vad kunde vara bättre?" (`maxLength`
    500, a polite "480/500" only from 450). A choice sends nothing by itself, so arrow keys never send: "Skicka"
    appears beside "Hoppa över" once one is chosen. It posts to the Worker's `POST /feedback`
    (`src/lib/feedback/feedback.ts`); on success "Tack!" with a check (`role="status"`, focused) takes the
    bubble's place. Until the visitor answers or skips, the figures and the lunchboxes shimmer under their labels
    with "Vi beräknar priset…" (`role="status"`; still under reduced motion); pressing "Skicka" shows them, as
    does "Hoppa över", which sends nothing and moves the focus to the heading. Answered or skipped is
    `Plan.rated`, so it is asked once a shopping trip: the first recipe in an empty basket (after "Töm veckan"
    or the last recipe taken out) starts a new trip and asks again; a changed count or "Ångra" doesn't. A failure shows a
    friendly line with the technical message closed under it (below, Working in this repo) and the button turns
    "Försök igen", keeping the choice and the text. Without an API URL (a local demo-only build) there is no
    bubble and no shimmer.

  Picking a store remembers it and opens `/matlador/`. Without a remembered store, every `/matlador/` view
  sends the visitor to `/`.
- A recipe opens in a drawer over the list (`Drawer.tsx`, a native modal `<dialog>`; `RecipeDrawer.tsx` and
  Laga use it, with the address in `useDrawerAddress.ts`): a side panel on
  the right on a wide screen, with the list moving left beside it, and a full-height sheet from the bottom on
  a phone. It shows `RecipeDetails` (`RecipeView.tsx`): the facts, a portion stepper ("− 14 matlådor +") that
  scales every amount (`src/lib/recipes/quantity.ts`), "Lägg i varukorgen" with a quiet line under it on what
  the count leaves over of a pack (and a tap to the count that uses it up, when one is near), the
  ingredients, the steps and a link to the original. A recipe in the basket shows "I varukorgen" with a quiet
  "Ta bort ur varukorgen" beside it: the drawer stays open, now with "Lägg i varukorgen" (focused, if the
  removal had the focus) and "Ångra" in an undo bar inside the drawer (`UndoSnackbar` `contained`, on a sticky box at the end of the recipe, since a fixed bar in
  the drawer would scroll with it, and outside the modal it would be inert). The address is
  `/matlador/?recept=…` (`recipeHref`; `?lage=fynd&recept=…` in Mina fynd), so reload, shared links and
  Back/Forward work; Escape, ✕ or a tap outside close it, and focus goes back to the recipe's row. "Lägg i varukorgen" closes
  it too: the job is done, so the drawer shrinks down into the basket on the Handla tab (`basketIcon`), which
  lifts a little as it takes it in (`receiveInBasket`) and counts the lunchboxes, and a status
  outside the dialog says "4 matlådor i varukorgen" (the drawer has no "Visa veckan"; the tab is the way on). The old
  address `/matlador/recept/?id=…` replaces itself with the new one.
- Stores near (demo mode only, for now): the recipe drawer says where a store near the chosen one sells a line
  for less, in a quiet line under the food with a map pin ("14 kr billigare hos Prisbilla Mariatorget · 3,2 km",
  after a small "Rea" tag when the offer there does it), and by the price "≈ 40 kr/matlåda med 2 butiker nära".
  Laga's cooking view shows none of it. The stores are those within 5 km, at most three, nearest first
  (`src/lib/stores/nearby.ts`, the chosen store's coordinates looked up in the store list, so `SelectedStore`
  is unchanged). Each line is priced as the recipe is, offer or shelf (`cost.lines`), and compared with the
  same line there (`src/lib/offers/nearby.ts`): it counts from 5 kr and 10 % off (`worthIt`), staples never; at
  most two extra stores, picked greedily by what each adds; the summary only from 10 kr off the recipe.
  Between the basket's buttons and the ingredients, "Värt en omväg" (idea N3 from the design lab): when the one
  store that saves the most on its own saves 15 kr or more at the chosen count (`detour`), a cream card with a
  tomato edge and a store tile, "Spara 20 kr på Prisbilla Mariatorget", "3,2 km från din butik", the lines it
  saves on, and "Handla där också" (primary) and "Inte nu". "Inte nu" hides it for that recipe and store; "Handla
  där också" makes the store an extra store, and the card a quiet "Du handlar också på …" with "Ångra". Both
  live in localStorage per store and mode for the ISO week (`src/lib/plan/detours.ts`, `useDetours.ts`), at
  most two extra stores, and no new card once there are two. The focus goes to "Ångra" once taken, back to
  "Handla där också" once undone, and on to the first ingredient after "Inte nu"; a hidden status says what
  moved. Handla buys a row at the extra store that saves the most on it, by `worthIt` on the row's whole cost,
  in a group of its own after the categories ("Hos Prisbilla Mariatorget · 3,2 km", a pin, a tomato edge) at
  that store's prices, multi-buys counted where the week reaches them; its usual cost stays the chosen store's,
  so the detour's saving counts in what the week saves (`shoppingList(…, extra)`; Veckan, Klart and
  `recipeCosts` pass the same extra stores). Rows keep their keys, so Hemma, I korgen and their undo work as
  ever. `loadNearby` in
  `src/lib/week.ts` builds the neighbours from the demo data already loaded, and outside demo returns none
  without a request. Real data waits for phase 2: a Primat key with a bigger row quota, since every store near
  costs its own offers call; and Primat has prices only for offers, so there it would compare offers only,
  unless a store's tier is "full".
- Links that open a new tab use `ExternalLink.tsx`: `target="_blank" rel="noopener noreferrer"`, a new-tab
  icon and "(öppnas i ny flik)" in the name. An offer links to the product search of its chain's own site
  (`src/lib/offers/link.ts`), since Primat's rows have no URL.
- The ingredient list is made to cook from: the amount, the food and a small "Rea" tag. A line with an offer
  or a product behind it is a `<details>`. Opening it shows the pack to look for (name, brand), its price,
  the offer's last day and what the line costs (progressive disclosure). Keep the closed list that plain.
- A members-only offer (Primat folds it into `offer_price` and sets `member_price` while it runs:
  `isMemberOffer` in `src/lib/offers/member.ts`) is tagged with the chain's name for it instead of "Rea" and
  "På rea": "Stammispris" at ICA, "Klubbpris" at Hemköp, "Medlemspris" elsewhere. The app doesn't know whether
  the visitor is a member, so Handla buys it at the usual price, with the member price beside it, and the
  week's cost and savings never count it.
- The tab bar (`TabBar.tsx`) is Apple's tab bar, fixed at the bottom of every `/matlador/` view while a store
  is chosen (not on `/`): Matlådor, Veckan, Handla (with a badge of how many lunchboxes the basket holds) and
  Laga, each an icon over an always visible label, the current one `aria-current="page"` on a tomato capsule
  (`/matlador/klart/` has no tab of its own, so none is current there).
  On a phone it is a strip of thick cream glass (solid cream under `prefers-reduced-transparency`) over the
  home indicator's room. From 601px wide it is a floating dock, the width of its tabs and `--dock-gap` above
  the bottom edge (the design lab's M3): blurred thick glass with a dark ring and a deep shadow, over a strip
  that darkens the view towards the edge, so the dock never melts into the cream rows passing under it. The
  strip takes no taps (`pointer-events: none`); the dock does.
- No back links ("← Veckan"): the tab bar is the way between views, and the browser's Back works as ever.
  The klart view ends with "Laga mat" (primary) and "Till veckan".
  The tabs are a list in `TabBar.tsx`: a new view is one more entry, and a tab navigates towards its side of the bar
  (`tabMove` in `src/lib/viewMoves.ts`). The
  views leave room for it at the bottom
  (`shell.module.css`, `--tab-bar-height`), and the recipe drawer is in the top layer above it
  (`tabs.spec.ts` checks that it never covers content).
- The plan (basket, calendar, ticks) lives in `localStorage` per store and per mode (`src/lib/plan/`). It
  keeps a snapshot of each basket recipe (`Plan.recipes`), saved when it goes into the basket and dropped
  with it, for Laga, as are its saved price (`Plan.prices`) and whether it was cooked (`Plan.cooked`). A recipe leaves the basket with `removeRecipe` (`src/lib/plan/removal.ts`; the drawer,
  Handla and Veckan's "Ta bort"): its days, its snapshot, price and cooked mark, and the "I korgen" and "Hemma" ticks of the rows only
  it needed go too, so a row it shared just shrinks; `restoreRecipe` is the "Ångra", putting it back in its
  place with what it had, on top of whatever changed since. In demo
  mode every product has a price, so the week's cost is exact. With real data only the offers have one, so
  the totals are the offers' and are marked "≈".
- Every `/matlador/` view reads one load of the store's week (`src/lib/week.ts`), so opening a recipe, the
  week or the list costs no request. Search and filters run in the browser over the recipes the API returned.
- Next 16.5's export writes a nested page's prefetch segment under folders, while the router asks for a dotted
  name. `scripts/flatten-segments.mjs` (part of `npm run build`) writes the dotted copies. Without them, a
  navigation in WebKit can stall on an empty page.
- Every navigation between views animates: wrap each page's content in `ViewSlide` and navigate with one of
  `VIEW_TYPES` (`src/lib/viewMoves.ts`): `["nav-forward"]` (deeper), `["nav-back"]` (back out), or a tab's
  `nav-tab-next` and `nav-tab-prev`, which only `TabBar` sends. The header, footer and table live in the
  layout; the header and table stay put, and the footer, which ends the view and sits higher on a short one,
  leaves and comes with the rest of the view (`page-footer`, its box moving at 30%, when no view shows). The CSS
  is in `globals.css`, after the design lab's C33 and C9, on one 450ms timeline (`--view-time`).
  - **Two views are never visible at once.** The leaving view is gone (opacity 0) before the arriving one shows,
    and nothing is blurred: a blur let the old view show through the new one. `tests/e2e/transitions.spec.ts`
    steps every kind of navigation through in frames of 1/60s, on desktop, mobile and iPhone, and fails if
    the old view shows more than 0.15 while the new one does.
  - A step deeper or a tab switch (C33): everything old leaves at once, 12px upwards, gone at 28%
    (`--ease-standard`, so it moves the moment the tab is tapped). The new view comes in in three steps from
    24px below (`--ease-decelerate`): its heading from 30%, its middle part from 39%, the rest from 48%. The middle part is what sits right under the
    heading, in reading order: Matlådor's store, mode and search; Handla's recipe card and "0 av 10 klara";
    Veckan's cost line; Klart's figures and rating. Laga has none, and Veckan's stacks sheet comes with the days,
    so it frosts them in the view's snapshot as it does at rest. Mark a view's heading and middle part with
    `viewPart(...)` and add the name to `VIEW_PARTS` (`src/lib/viewMoves.ts`); each part has a naming rule and
    a step in `globals.css` (`transitions.test.ts` checks). Names are per view, so the two views' parts never pair.
    A part is its own layer, with nothing behind it to frost, so its backdrop filter is off while it is named:
    Chromium drew an arriving glass part's filter at full strength while the part was still at opacity 0.
  - Back out (C9, mirrored): every heading is named `view-heading`, so the two roll through one clipping box,
    the old one down and out by 33%, the new one in from above after it; the rest fades out by 30% and the new
    view fades in from 8px above after 33% (`--ease-standard`).
  - The rules select by the navigation's type (`:active-view-transition-type`), never by `view-transition-class`,
    and every old layer is at opacity 0 unless its animation says otherwise. WebKit runs a view transition's
    animations on the wrong layers now and then: a leaving view's animation ran on an empty
    `::view-transition-new(...)` of its name, and the real old layer stayed at opacity 1 on top of the new view
    to the end. It happened with class selectors and with type selectors, on different runs. WebKit applies
    `overflow: clip` to the heading's group (computed style in the iPhone project); its pixels can't be checked
    headless on Windows, where a screenshot shows the new view as the page, not as its layer.
  - The table moves with them: the landing's sharp photo grows a little (1.06) as it gives way to the blurred
    one, in `--view-time` on `--ease-camera`. Between two inner views it darkens a little while no view is on it
    (`between-views`, `Table.module.css`), as the cards' shadows did, so it never flashes brighter.
  - Opened from its card while the card is on screen, the recipe drawer grows out of the card, from the card's
    round corners, its content fading in as it grows, and shrinks back into it (`origin` on `Drawer`, `data-recipe-card` on the card), on the drawer's own curve so it answers the
    tap at once; otherwise it slides in from the side. It leaves while still open and closes once it is out
    (`leave` in `Drawer.tsx`, `data-leaving`), Escape included: Safari has no `overlay` transition and hides a
    dialog the moment it closes, so closing first left nothing to see leave.
  - All of it turns off under reduced motion: nothing moves, the old view is gone at once and the new one fades in
    over 200ms, the drawer fades where it stands, the table cuts.
  - A view comes in whole: what slides in is the page as it is when the transition starts. So no `Suspense` inside
    a `ViewSlide` (`transitions.test.ts`): a boundary there is new on every navigation, and React showed its empty
    fallback while the view's code loaded, so Veckans matlådor slid in empty and popped in after. Without one, the
    navigation waits. For the same reason the store picker prefetches `/matlador/`, a demo week is made in the
    list's first render from the demo data the picker has loaded (`loadedWeek`; React runs a view's effects only
    after the transition, so the list slid in on its skeleton), and the first six cards' icons are eager, not lazy:
    React holds a transition for eager images on screen (up to 500ms), so the icons don't pop in mid-slide.
- The tab bar is its own layer in a transition (`view-transition-name: tab-bar`), above the views, still, and
  without a cross-fade. Name layers in `globals.css`, never in a CSS module: CSS Modules hash the name, and the
  rules for it stop matching (`src/app/transitions.test.ts`; `tabs.spec.ts` checks that a view comes in under
  the bar). A layer's snapshot has no backdrop, so mid-transition the bar's glass shows what passes under it
  unblurred, at its 6%.

### Feedback on a tap
Every tap answers at once, subtly, so the visitor sees it took and feels in control.
- **The press is CSS, in one place** (`globals.css`, "A press answers at once"):
  - Every `button`, `summary`, classed link, `[role="button"]` and `select` sinks to `--press-to` while held.
    That is `--press` (0.96) by default; a module sets `--press-small` (0.92) for an icon button,
    `--press-large` (0.98) for a card or a row, or `none` for none (not 1: `scale: 1` is a transform, and
    a card link's overlay shrinks to the link mid-tap, so the tap misses).
  - It takes `--press-time` on `--ease-calm` both ways.
  - A module sets `--press-to`, never `scale` on `:active`, so reduced motion stays in that one rule. Under
    reduced motion nothing moves; the control darkens a touch (`brightness(0.94)`).
  - A module with its own `transition` lists `scale` in it.
  - Where something else sinks than the element that is pressed, the module says so and handles reduced motion
    itself. That covers a recipe card's "Välj" or "Recept" (its face sinks, not the link that covers the card),
    a week cell through its invisible select, the tab's icon capsule and a rating's face.
- **What a tap changes moves a little** (`src/lib/motion/feedback.ts`):
  - A count that changes lifts and settles (`bump`, `useBumpOnChange`, `Bumped` for a number in running text).
    That covers the stepper, the Handla badge, "N av M klara", the total, the filter count and a week cell.
  - A check or a choice just made grows in (`pop`): a cooking step's ✓ and the rating's face.
  - A colour that changes with the state glides for 160ms (a chip, a rating's face, a cell).
  - What a disclosure opens fades in and settles 4px down. That is `::details-content` where the browser has
    it, `@starting-style` for the row details and the filter panel.
  - Never on the first render: a value that is just shown stays still. Never under reduced motion.
- **Haptics:** `tick()` gives a short vibration when something is confirmed: an item in the cart or at home, a
  recipe in the basket, a cooking step done, and a swipe that arms. Only Chrome on Android has the Vibration
  API; iPhone has no web haptics, so there it is silent. Don't use the hidden-switch trick, which iOS closed.
- **Hover is for pointers:** wrap `:hover` in `@media (hover: hover)`, or it sticks after a tap on a phone. Keep
  the focus ring off `:hover`, or a tapped link looks focused.

### Minimalism

- No helper, explanatory or marketing text. Every visible word must be needed to use the page.
- No visible form labels: name inputs with `aria-label` (and keep a short `placeholder` as the hint).
- No mock or data-source notices in the UI. The only data credit is the footer line
  "Prisdata från primat.nu | Recept från Tiny Plates", which the data sources require.
- The exceptions are what the owner asked for. Demo mode: a "Demo" switch in the header, off by default.
  While it is on, the footer reads "Påhittad demodata", so made-up prices are never taken for real ones.
  The landing's notes (Views), a question and a dish each, to make the landing less still.
  The guided tour (below), since without it a visitor didn't understand what to do or how to use the app.
  And by the shopping list's total: "Kolla priset på hyllan. Kedjornas kampanjdata kan vara fel.", since
  the chains' campaign data has been seen wrong in the store.
  And the klart view's feedback bubble (Views), "Hur gick handlingen?", since the owner wants to hear how the
  shopping went: one question, no further explanation, and the developer leaning in to ask it.
  And the filter menu's item limit, a slider with a visible "Varor att köpa" and its value ("Högst 12", "Ingen
  gräns" at the top, 50, which is the default), since the owner wants to read the limit while setting it
  (`itemLimitFilter` in `src/lib/recipes/filter.ts`). It counts the items to buy at full price (not on offer,
  staples aside), and clears as the other filters do ("Rensa", or its "Högst 12 varor att köpa" chip).
- Screen-reader status messages go in a visually hidden `role="status"` element, not on screen.

### The guided tour

The owner's second exception to "no help text": a tour of coach marks, one short sentence at a time, from the
store search to Laga, so a 60-year-old knows what to do on every view without too much at once.

- The steps are data in `src/lib/tour/steps.ts`: id, view, the `data-tour` name of the element to point at,
  one sentence, and what else moves it on: a view opened (`until`), or something the visitor did (`on`), which
  the component sends with `tourEvent()` (a `CustomEvent("matladan:tour")`). Every step has "Nästa" ("Klar" on
  the last), the owner's call, so the visitor is never stuck on a step. On a step that asks for a view (the
  tabs, "Se vad det kostade", "Laga mat"), Nästa opens it through the link the step points at; on a view's
  last step, when that link isn't there yet (Handla's list not done), Nästa opens the next view itself. The rules (which step shows where, skip,
  restart) are pure functions in `src/lib/tour/progress.ts`, unit tested.
- The guide never does anything for the visitor: no step moves on by time, and it never scrolls the page (no
  scroll into view, no scrolling the list or the calendar). With its element out of sight above or below, the
  bubble waits at that edge of the screen, its arrow towards it (`bubbleSpot` in `Tour.tsx`).
- The owner's eleven, in order: the store search; Mina fynd (the segmented control); the first recipe card; "Lägg i varukorgen"; the Veckan tab; Veckan's three ("Här planerar du veckan…", "Dra en matlåda till en
  dag…" until every lunchbox is on a day, "Tryck Fyll veckan…"); the Handla tab; every row of the list; "Se vad det
  kostade"; Klart's rating; "Laga mat"; Laga's first card.
- A step whose element the view hasn't got moves on at once (`skipWithout`, a marker that the view is ready):
  "Fyll veckan" with every lunchbox on a day (marker: the calendar), the rating when it isn't asked (answered
  this trip, or a build without the API; marker: the Matlådorna card, which shows once the question is gone).
- The recipe step is a bubble above the first recipe card ("Tryck på en av maträtterna du vill laga!", `side:
  "above"`), the ring on the card and the darker spotlight over the rest (`tint: "dim"`), the owner's call: any card
  is right, and opening one moves on. The ring and the tint's hole follow a round element's corner and its
  `corner-shape` (`followCorners`).
- Where a bubble lies (`place` in `Tour.tsx`), checked on phones and desktop:
  - It keeps to the content column: the open drawer's, or the view's own (`main`'s child, 760px at most), also
    for a tab's step. Nearly as wide as the column (`FILL_COLUMN`), it takes the whole column.
  - It is only as big as its sentence and buttons need, the owner's call: never grown or padded to cover what
    its edges meet, so no empty band in it. Its edges may lie over the page. Beside an element as wide as the
    column it keeps to the column's right, and its left edge never splits a heading's word (`headingWordAt`).
  - The ring is always whole: a bar or sheet over the element shortens it, with a straight side there, instead of
    hiding a side.
  - The shown band ends at the tab bar's tabs (the dock on a wide screen, not its darkening strip) and above a
    sheet floating over the element (`data-tour-floor`).
- Veckan's three, the owner's calls:
  - "Här planerar du veckan" spotlights the days (`tint: "dim"`, `--tint-dim`) and leaves the stacks' sheet
    tinted, so nobody starts dragging yet: a sheet floating over the element (`data-tour-floor`) ends the shown
    band, as the tab bar does.
  - "Dra en matlåda" has no tint, its ring on the stacks, its bubble at the top of the screen with no arrow
    (`side: "top"`), and every empty slot outlined in tomato while it lasts, so the days read as where to drop.
    It stays until every lunchbox is on a day (`week-placed`), or Nästa. Its film, one row above the sentence:
    a lunchbox lifts off a stack and lands on Monday's lunch, once, and the sentence fades in as it lands;
    under reduced motion it shows where it ends.
  - "Fyll veckan" spotlights the button. The tint takes no taps.
- On Handla one step guides through every row, one at a time, and moves on when the list is done
  (`all-done`), or with "Nästa": the ring is on the first row still to mark, and the bubble counts them, "Vara 3 av 12"
  (`counter`, from the progress line's `data-done`/`data-total`), with both ways to mark it at once, "←
  Hemma: det du redan har" and "I korgen →: det du lagt i korgen" (`hints`). A row marked out of turn, and
  undo, just move the ring and the count. Then "Se vad det kostade", the rating ("Berätta gärna hur det gick,
  eller hoppa över.", on when answered or skipped), the klart view's "Laga mat", and Laga's card.
- `useTour.ts` keeps the progress in localStorage, the step, `done` or `skipped` under `matladan:tour:v1`,
  across views and visits. Handla and Laga have no first-visit intros any more (the old
  `matladan:tour:intros:v1` is read by nothing). A step saved by an earlier tour reads as the one that took it
  over (`RENAMED`: "portions" as "add", "fill" as "plan", Handla's old "home", "cart", "multibuy" and "all" as
  "mark").
- `Tour.tsx` draws it: a tomato ring around the real element, a light `--tint` over the rest (never black)
  that leaves clear what the element has opened (its drawn `data-tour-part`s, such as the store search's
  results, so the list the visitor picks from never looks disabled),
  and a bubble of thick cream glass beside it with the sentence, "Nästa" ("Klar" on the last step) and "Hoppa
  över guiden". Ring and bubble are manual popovers in the top layer; while the drawer
  is open they go inside it, opened after it, so they are above it and not inert. They are placed by script each
  frame (they follow scrolls, resizes, transitions) and laid on the page (`position: absolute`, `put`), so they
  move with the page as the element does: with its keyboard up, Safari on an iPhone moved fixed boxes off the
  store search. Fixed only beside an element in the tab bar, and for the bubble waiting at an edge. The bubble
  faces the element and what it has opened (the search results), never over them, and stays inside what the
  screen shows (`visualViewport`, so above the keyboard) and clear of the tab bar.
- A bar the page scrolls under is marked `data-tour-cover` (the list's sticky toolbar). The ring, which is in
  the top layer, is clipped to between that bar's bottom, when stuck, and the tab bar, so it goes under them as
  the element does; the tint's hole and the bubble keep to the same band.
- On Handla's step the rest of the list is tinted, the owner's call, and a category's label has room for the
  ring round its first row. The rating has no tint (`tint: false`). While a lunchbox is on its way to a day
  (held, or a stack chosen) the ring, tint and bubble step aside, so every day is in sight. Rows on their way
  off the list are never tour targets, or the tour would jump, and
  scroll, to the next one.
- While a view changes or a drawer grows or leaves (`data-tour-wait`), the ring, tint and bubble step aside, so
  nothing slides in under them, and fade back in once all stands still; the bubble keeps the focus meanwhile. A
  bubble above its element has only a short shadow, so it never darkens what to tap. Between two steps the tint
  stays put, never a bright frame.
- The bubble takes the focus (so a screen reader reads the step); Tab out of it goes to the element, and
  Escape or "Hoppa över guiden" ends the tour for good. No animation under reduced motion, and on Handla the
  first row's peek (it slides left to show "Hemma", then right to show "I korgen", once each) is off there
  too.
- "Visa guiden" in the footer starts the tour over from the landing.
- Every e2e test starts with the tour seen (`TOUR_DONE`, seeded by `playwright.config.ts`); `tour.spec.ts`
  starts from nothing and walks all eleven steps with a finger (`tests/e2e/finger.ts`): on each, "Nästa" is
  there, the page stands still, the ring is on its element and the bubble off what is tapped. Check phones with
  the project skill [`.claude/skills/mobile-test/SKILL.md`](.claude/skills/mobile-test/SKILL.md).

### Layout

- The landing view never scrolls, on any screen, also with the search results open. Other views may.
- Dropdowns, popovers and overlays are absolutely positioned and scroll on their own
  (`max-height` + `overflow-y: auto`). They must never push the page down or shift the layout.
  `tests/e2e/store-picker.spec.ts` guards this for the store search, `lunchboxes.spec.ts` for the filter menu.
- Phones first: inputs and selects at least 16px (iOS zooms in on smaller ones),
  `appearance: none` on search fields, and `Picker` owns every select's `appearance`. The `iphone` Playwright project runs every test in WebKit.
- Search, filter and sort sit in a sticky bar above the results (Apple's floating chrome): once stuck it
  turns into thick cream glass that the cards scroll under, with a soft shadow instead of a line at its
  edge, and solid cream under `prefers-reduced-transparency`.
- Layout reference: oryzo.ai, for its style only (never its images, fonts, text or code): one full-bleed
  photo, a huge tight wordmark, one glass control in the middle, and on the landing only the notes beside.
- Cards on the inner views are solid cream with ink text; titles, summaries and figures above them sit
  straight on the blurred table in cream, with small uppercase oat labels.

### Scrollbars

- Custom everywhere: a thin oat pill on a transparent track, tomato under the pointer, on the page and in
  every panel that scrolls. `scrollbar-gutter: stable` keeps views from jumping.

### Type and shape

- Geist (`next/font`, 400–800). Weight builds the hierarchy: 800 for the wordmark, 700 for view titles and
  big figures, 600 for card titles, buttons and labels, 500 for controls, 400 for text.
- Tracking by size, never one value for all: `--tracking-display` on big titles (tighter still on the
  wordmark), `--tracking-title` on card titles, `--tracking` (near zero) on text, `--tracking-label` (wide)
  on small uppercase labels. Tight line height on big titles, 1.45 on text, never under 16px.
- Cream text on the photo carries `--text-on-wood-shadow`, and the veil and the shades behind the wordmark and
  the label keep it at AA without it (measured per glyph pixel: the wordmark at 3:1, the label and the footer
  at 4.5:1, on desktop, iPhone and Pixel).
- Corner radius `--radius` (3.6px), card shadow `--shadow-card`. The recipe cards alone are round, `--radius-card`
  (32px, or `--radius-card-squircle` where the browser draws `corner-shape: squircle`).
- No recipe photos: they belong to their publishers. Link to the recipe instead.
- The recipe cards in Matlådor are K1 from the design lab: tall cards, two side by side on a phone and as many
  as fit (none under 240px) on wider screens.
  - `recipeKind` (`src/lib/recipes/emoji.ts`) sorts a dish into one of 12 kinds, plus "ovrigt", by the same
    words that pick its emoji. The kind picks the card's tone (`TONE_BY_KIND` in `WeeklyLunchboxes.tsx`: oat,
    peach, tomato, wood or shade) and its clay icon (`DishIcon`). The other views keep the emoji, drawn by the
    visitor's own system.
  - The clay icons are ours, not a publisher's: three.js scenes in code (`scripts/icons/`), one studio, one
    light and one material for the whole set, rendered to `public/images/dishes/<kind>-{160,320,480}.webp` by
    `node scripts/icons/render.mjs [kind ...] [--preview <png>]`. Commit the webp files; the build doesn't
    render. A new kind needs an icon in `icons.js`, a tone in `render.mjs` and a render (`DishIcon.test.ts`
    checks). An icon may use the food's own colours beyond the palette; the card's tone carries the palette.
    The same script renders `fel`, the error notice's tipped-over pot, which is no kind of dish.
  - The tone's field at the top fades into a light tone the title sits on: one background gradient in oklab,
    eased in stops, so no edge shows. No glass layer: a backdrop blur ignores its fade mask in Chromium.
    `palette.test.ts` checks the text on every tone, from the field to the bottom.
  - On a card: "N på rea" on top, the icon, the title, the time and the price per lunchbox on one row ("40 min ·
    ≈ 27 kr/matlåda"; the time alone without a price, as with live data), "använder din rest av …" when the
    basket leaves something it would use (`src/lib/plan/leftovers.ts`), and "Välj" at the bottom. The row stays one
    row: on a phone's narrow card (a container query) "/matlåda" is hidden to the eye only, "40 min · ≈ 27 kr".
  - "Välj" is the card's one control: a link to the recipe's drawer (it puts nothing in the basket), named
    "Välj Linssoppa" for a screen reader, whose overlay covers the whole card, so a tap anywhere opens it and
    there is one stop per card in the tab order. A 44px pill concentric with the card's corner, tomato with a
    darker tomato rim (the rim keeps its edge at 3:1 on the oat and peach bottoms), ink with cream text on the
    tomato tone (`--action-*`; `palette.test.ts` checks every tone). The focus ring goes round the card.
  - Under the pointer the card lifts off the table (`--shadow-card-lifted`) and the icon a little more; under the
    finger "Välj" sinks. Under reduced motion only the shadow answers, and a press darkens "Välj".
  - Everything else belongs in the recipe drawer.

## Working in this repo

- No big assumptions: plan first, then build. Before any change that isn't a mechanical fix, write the plan:
  what changes, where in the code, and how it will be verified.
  - Settle the details with what the repo already has: the rules in this file, the existing components,
    tokens and patterns, and how a similar case is already handled. Accessibility, focus, tap sizes,
    reduced motion, error copy, timings and test layout all have a pattern to follow.
  - Ask the owner about the bigger decisions those don't answer, before building:
    - what the visitor sees or reads that is new: wording, placement, a new kind of control or view;
    - what the app does differently: behaviour, what happens to saved data;
    - anything that changes scope, cost or calls to an outside service.

    An edge case follows an existing pattern where one fits. Ask about it only when none does and the
    choice is visible to the visitor.
  - List the details settled from existing patterns in the PR, so the owner can check them afterwards.
  - Work handed to an agent carries the owner's answers in its brief. The agent follows the same line and
    stops to ask only about a bigger decision.
- Before pushing: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`. After a change a
  visitor sees or touches, also the project skill `mobile-test` (`npm run test:mobile`, `npm run tour:shots`,
  and the owner's iPhone).
- Linux WebKit (CI, the Playwright Docker image) paints on the CPU in e2e (`WEBKIT_SKIA_ENABLE_CPU_RENDERING` in
  `playwright.config.ts`). On its default GPU path, without a GPU, the page drew no frame for 5-6 s at a time
  while its scripts ran on, and the store pick in `build.spec.ts` failed 10 of 12 runs.
  - When a WebKit trace shows a tap that waited seconds for "stable", check the screencast for missing frames
    before blaming the app.
  - In a trace, a `HEAD` of a page followed by its `__next._tree.txt` and `__PAGE__.txt` is the router's prefetch
    in export mode (a `Link` coming into view, or `router.prefetch`), not a reload: a reload is a `document`
    request.
- A failure never shows a status code, an error code or an API's message in its visible text: those go only
  in the closed "Visa tekniskt fel" `<details>`. Every failure surface uses the shared notice, `ErrorNotice`
  (the `fel` pot, a friendly heading and line as the only `role="alert"`, "Försök igen", the details; `compact`
  on the landing, which never scrolls), or `TechnicalDetails` under a small inline line, as Feedback does. The
  Swedish copy is one table in `src/lib/errors.ts`, by surface and cause (offline, the price source, the recipe
  source, our server, anything else), told apart by the Worker's `price_*` and `recipe_*` codes and the status.
- No secret key reaches the browser: the Tiny Plates and Primat keys are Worker secrets, and the app
  asks the Worker (`/recipes`, `/stores`, `/offers`). The build only learns whether Primat is configured.
- Feedback (`POST /feedback`, `api/src/feedback.rs`) goes into its own KV namespace, binding `FEEDBACK`, as
  `feedback:<ISO time>:<random suffix>` → `{ rating, comment, at, chain, demo }`: nothing that names the
  visitor, never the IP. The Worker refuses (400 `invalid_feedback`) a body over 4 KB, a rating that is not an
  integer from 1 to 5 and a trimmed comment over 500 characters, never cutting it. A per-client cooldown of a
  minute (KV's shortest TTL) is a key named by a SHA-256 of CF-Connecting-IP (429 `feedback_too_soon`): a
  speed bump, not a lock, since KV is eventually consistent and an IPv4 hash can be reversed, which is why it
  lives only a minute and never beside a feedback. The owner reads it with `npm run feedback`
  (`scripts/feedback.mjs`, wrangler's own login); tests never call the real namespace.
- The Rust backend is tested in Docker (no local Rust toolchain); see README.md for the command.
- Matching a recipe line to an offer (`api/src/recipes.rs`, `markOnSale`) decides what the visitor buys: a match
  means the same product, never shared letters.
  - No substring or "run of parts" match, either way round. A compound matches on its head, the last word or id
    part ("färskpotatis" is potatis, "kycklingbuljong" is no kyckling, `tomato-paste` no tomato), with named,
    commented exceptions for a head that agrees on another product (sötpotatis, kokosmjölk).
  - A new or changed matching rule (ids, words, categories, Tiny Plates fields) comes with near-miss tests, a
    compound with another head (kycklingbuljong vs kyckling, tomatpuré vs tomat, sötpotatis vs potatis, lövbiff vs
    nötfärs), next to the hits it must keep.
  - When several offers cover a line, the exact product wins before the cheapest: narrow to it in the Worker, since
    `cheapest` (`src/lib/plan/shopping.ts`) picks among whatever covers the line.
  - A change in what matches bumps `pantry:vN` (`api/src/query.rs`): the cache key's fingerprint tracks only fields.
  - Check matching on fixtures with real product names (the owner's store finds, such as "Lövbiff Färsk ca 500g
    Hacksta Köttdisk"), never against the live Tiny Plates or Primat APIs.
- Every change goes through a PR. CI must be green. A merge to `main` deploys to production, so merge
  only when the owner says so.
- The deploy has two slots, Workers `matladan-api` (a) and `matladan-api-b` (b, `[env.b]` in
  `api/wrangler.toml`), and the site's `slot.json` names the live one.
  - A deploy updates the slot that is not live, builds the app against it, and the Pages publish is the swap.
    So an API change need not be backward compatible: an app only ever talks to the API it was built with.
  - The Worker names its build (the commit) in `X-Matladan-Build`. An app that meets another build has outlived
    two deploys, and reloads once (`checkBuild` in `src/lib/api.ts`). What the visitor saved is in localStorage.
  - "Byt tillbaka" (`.github/workflows/swap-back.yml`, run by hand) publishes the previous build again, which
    talks to the other slot, still on its code. It builds nothing and takes about a minute.
  - Both slots share slot a's KV namespaces: the deploy reads their ids from slot a's bindings and fills them into
    `api/wrangler.toml` for that deploy only, so nobody copies them by hand. The recipes' cache key carries
    the fingerprint of the response's fields (`recipes::response_shape`), so a new shape never meets an old
    app. Bump `pantry:v6` only for a change in meaning that keeps the fields. Primat's bodies are cached as
    Primat sent them.
  - Keep `[vars]` and `[env.b.vars]` in step: an environment inherits neither vars nor KV bindings.
- UI text is Swedish; code, comments and commit messages are English.
