"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { formatPrice, offerUntil } from "@/lib/offers/format";
import type { Pantry } from "@/lib/offers/ingredients";
import type { Neighbour } from "@/lib/offers/nearby";
import { lunchboxPrices } from "@/lib/plan/cost";
import { boxesText } from "@/lib/plan/leftovers";
import { placeRows, savePrices, totalPortions, type Plan } from "@/lib/plan/plan";
import { removeRecipe, restoreRecipe } from "@/lib/plan/removal";
import {
  arrangeList,
  shoppingList,
  weekTotals,
  type RowOffer,
  type ShoppingGroup,
  type ShoppingRow,
  type Side,
} from "@/lib/plan/shopping";
import { useDetours } from "@/lib/plan/useDetours";
import { useStorePlan } from "@/lib/plan/usePlan";
import { bump, tick } from "@/lib/motion/feedback";
import { tourEvent, useTour } from "@/lib/tour/useTour";
import type { Recipe } from "@/lib/recipes/client";
import { recipeEmoji } from "@/lib/recipes/emoji";
import { wholeKronor } from "@/lib/recipes/price";
import type { SelectedStore } from "@/lib/stores/selection";
import type { Side as Way } from "@/lib/swipe";
import { useBasketWeek } from "@/lib/useWeek";
import { viewPart } from "@/lib/viewMoves";
import { Bumped } from "./Bumped";
import { ErrorNotice } from "./ErrorNotice";
import styles from "./ShoppingList.module.css";
import { StoreRequired } from "./StoreRequired";
import { UndoSnackbar, type Notice } from "./UndoSnackbar";
import { useSwipeRow, type Action, type RowPhase } from "./useSwipeRow";

type Update = (change: (plan: Plan) => Plan) => void;

/** A row on its way from one side to another, and the way it slides. */
interface Move {
  from: Side;
  to: Side;
  way: Way;
}

/** What the undo bar takes back: one row, or a whole section, moved from one side to another. */
interface Moved extends Notice {
  kind: "rows";
  keys: string[];
  from: Side;
  to: Side;
}

/** Or a recipe taken out of the basket, with the plan as it was before, to put it back as it was. */
interface Removed extends Notice {
  kind: "recipe";
  recipeId: string;
  before: Plan;
}

type Undoable = Moved | Removed;

/** What a row's buttons do: "Hemma" and "I korgen" on the list, "Tillbaka till listan" in the sections. */
type Choice = "home" | "cart" | "back";

interface RowButton {
  choice: Choice;
  text: string;
  run: () => void;
}

/** The week's shopping list, to tick off in the store. */
export function ShoppingListView() {
  return (
    <StoreRequired>{(store) => <ShoppingList store={store} />}</StoreRequired>
  );
}

function ShoppingList({ store }: { store: SelectedStore }) {
  const { plan, update } = useStorePlan(store);
  const { state, retry } = useBasketWeek(store, plan);
  const { extra } = useDetours(store);
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <section className={styles.view} aria-labelledby="shopping-title">
      <h1
        id="shopping-title"
        className={styles.title}
        ref={titleRef}
        tabIndex={-1}
        {...viewPart("handla-heading")}
      >
        Handla
      </h1>
      {state.status === "loading" && (
        <p className={styles.status} role="status">
          Hämtar veckan…
        </p>
      )}
      {state.status === "error" && (
        <ErrorNotice surface="shopping" failure={state.failure} onRetry={retry} />
      )}
      {state.status === "ready" && (
        <List
          plan={plan}
          update={update}
          groups={shoppingList(plan, state.week.recipes, state.week.pantry, extra)}
          recipes={state.week.recipes}
          pantry={state.week.pantry}
          extra={extra}
          fallbackFocus={titleRef}
        />
      )}
    </section>
  );
}

/**
 * The way a row slides out: to the right into the cart, to the left home. Back to the list it keeps going the
 * way it was swiped: to the left from the cart, to the right from home.
 */
function wayOf(from: Side, to: Side): Way {
  if (to === "bought") return "right";
  if (to === "home") return "left";
  return from === "bought" ? "left" : "right";
}

/** Where a row coming back slides in from: the side of the cart, or of home, that it comes from. */
function entryOf(other: Side): Way {
  return other === "home" ? "left" : "right";
}

/** The button a row's move back is undone with, so the focus lands where it was. */
function choiceFor(side: Side): Choice {
  return side === "home" ? "home" : side === "bought" ? "cart" : "back";
}

/**
 * What is left to buy, by category, then what is in the cart ("I korgen") and what is at home ("Hemma").
 * "I korgen" on a row, or a swipe to the right, puts it in the cart; "Hemma", or a swipe to the left, puts it
 * at home, out of the week's cost. Each comes with an undo. In a section, "Tillbaka till listan" or a swipe
 * the other way puts a row back, and "Alla tillbaka till listan" the whole section, with an undo.
 */
function List({
  plan,
  update,
  groups,
  recipes,
  pantry,
  extra,
  fallbackFocus,
}: {
  plan: Plan;
  update: Update;
  groups: ShoppingGroup[];
  /** The week's recipes and offers: a recipe taken out of the basket takes its rows along. */
  recipes: readonly Recipe[];
  pantry: Pantry;
  /** The extra stores near whose rows are bought there, at their prices. */
  extra: readonly Neighbour[];
  fallbackFocus: RefObject<HTMLElement | null>;
}) {
  const [moving, setMoving] = useState<ReadonlyMap<string, Move>>(new Map());
  const [entering, setEntering] = useState<ReadonlyMap<string, Way>>(
    new Map(),
  );
  const [notice, setNotice] = useState<Undoable | null>(null);
  const [openSections, setOpenSections] = useState<ReadonlySet<Side>>(
    new Set(),
  );
  const [basketOpen, setBasketOpen] = useState(false);
  // A control to focus as soon as it is on the page: one an undo brings back, which may still be on its way.
  const focusNext = useRef<string | null>(null);
  const snackbarRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const tourProgress = useTour();
  const groupsId = useId();

  const leaving = new Map([...moving].map(([key, { from }]) => [key, from]));
  const { open, bought, home, done, total } = arrangeList(
    groups,
    plan,
    leaving,
  );
  const complete = total > 0 && done === total;

  useEffect(() => {
    const selector = focusNext.current;
    if (!selector) return;
    const target =
      selector === TITLE
        ? fallbackFocus.current
        : listRef.current?.querySelector<HTMLElement>(selector);
    if (!target) return;
    focusNext.current = null;
    target.focus();
  });

  // The tour's "mark everything" step waits for this. Sent again whenever the tour moves on while the list is
  // done, so a step that waits for it never waits on a list that was done before it showed.
  useEffect(() => {
    if (complete) tourEvent("all-done");
  }, [complete, tourProgress]);

  // Done with the list: what a lunchbox cost is saved on the basket, for Laga to show without the week. Again
  // each time the list is done, so a count changed since counts.
  useEffect(() => {
    if (complete) update((next) => savePrices(next, lunchboxPrices(next, recipes, pantry, extra)));
  }, [complete, update, recipes, pantry, extra]);

  const totals = weekTotals(groups, plan.home);
  const tour = tourTargets(open, leaving);
  const rowsOn = (side: Side) => (side === "bought" ? bought : home);

  const closeNotice = () =>
    setNotice((current) => current && { ...current, open: false });

  const showNotice = (
    undoable: Omit<Moved, "id" | "open"> | Omit<Removed, "id" | "open">,
  ) => setNotice({ ...undoable, id: (notice?.id ?? 0) + 1, open: true });

  const setSectionOpen = (side: Side, isOpen: boolean) =>
    setOpenSections((current) => {
      if (current.has(side) === isOpen) return current;
      const next = new Set(current);
      if (isOpen) next.add(side);
      else next.delete(side);
      return next;
    });

  /** Saved at once, then the row slides away from where it was. */
  const move = (row: ShoppingRow, from: Side, to: Side) => {
    update((next) => placeRows(next, [row.key], to));
    if (to !== "list") {
      tick();
      tourEvent(to === "home" ? "home" : "cart");
    }
    setMoving((current) =>
      new Map(current).set(row.key, { from, to, way: wayOf(from, to) }),
    );
    setEntering((current) => withoutAll(current, [row.key]));
    // A section that empties closes, so the next row that goes there finds it as it always is.
    if (from !== "list" && rowsOn(from).length === 1)
      setSectionOpen(from, false);
    if (to !== "list")
      showNotice({
        kind: "rows",
        keys: [row.key],
        from,
        to,
        text: `${row.label} ${to === "home" ? "hemma" : "i korgen"}`,
      });
    else if (notice?.kind === "rows" && notice.keys.includes(row.key))
      closeNotice();
  };

  /** "Alla tillbaka till listan": the whole section back on the list at once, each row sliding in. */
  const moveAllBack = (from: Side, button: HTMLElement) => {
    const keys = rowsOn(from).map((row) => row.key);
    const order = groups.flatMap((group) => group.rows.map((row) => row.key));
    const first = order.find((key) => keys.includes(key));
    update((next) => placeRows(next, keys, "list"));
    setMoving((current) => withoutAll(current, keys));
    setEntering((current) => withAll(current, keys, entryOf(from)));
    setSectionOpen(from, false);
    showNotice({
      kind: "rows",
      keys,
      from,
      to: "list",
      text: `${keys.length} ${keys.length === 1 ? "vara" : "varor"} tillbaka till listan`,
    });
    // The button goes with its section: the focus moves on to the first row it brought back.
    if (first && button.contains(document.activeElement))
      focusNext.current = choiceSelector(first, "home");
  };

  const left = (key: string, { from, to }: Move) => {
    setMoving((current) => withoutAll(current, [key]));
    if (to === "list")
      setEntering((current) => withAll(current, [key], entryOf(from)));
  };

  /**
   * A recipe out of the basket: the rows only it needed leave the list, those it shared shrink. The focus goes
   * on to the next recipe's "Ta bort", or the one before; with none left, to the view's title.
   */
  const removeFromBasket = (
    recipeId: string,
    title: string,
    button: HTMLElement,
  ) => {
    const ids = plan.items.map((item) => item.recipeId);
    const at = ids.indexOf(recipeId);
    const neighbour = ids[at + 1] ?? ids[at - 1];
    update((next) => removeRecipe(next, recipeId, recipes, pantry));
    showNotice({
      kind: "recipe",
      recipeId,
      before: plan,
      text: `Tog bort ${title}`,
    });
    if (!button.contains(document.activeElement)) return;
    focusNext.current = neighbour ? removeSelector(neighbour) : TITLE;
  };

  const undo = () => {
    if (!notice?.open) return;
    const hadFocus =
      snackbarRef.current?.contains(document.activeElement) ?? false;
    if (notice.kind === "recipe") {
      const { recipeId, before } = notice;
      update((next) => restoreRecipe(next, before, recipeId, recipes, pantry));
      closeNotice();
      // It comes back where it was, in the open summary, and from Ångra the focus goes to it.
      setBasketOpen(true);
      if (hadFocus) focusNext.current = removeSelector(recipeId);
      return;
    }
    const { keys, from, to } = notice;
    update((next) => placeRows(next, keys, from));
    closeNotice();
    if (to === "list") {
      // A whole section comes back: its rows slide out of the list into it, and it opens as it was.
      setEntering((current) => withoutAll(current, keys));
      setMoving((current) =>
        keys.reduce(
          (next, key) =>
            next.set(key, { from: "list", to: from, way: wayOf("list", from) }),
          new Map(current),
        ),
      );
      setSectionOpen(from, true);
      if (hadFocus) focusNext.current = `[data-all="${from}"]`;
      return;
    }
    // A row still on its way out turns around; one already gone comes back in.
    setMoving((current) => withoutAll(current, keys));
    setEntering((current) => withAll(current, keys, entryOf(to)));
    // Ångra goes with the bar: the focus moves on to the button the row was moved with.
    if (hadFocus) focusNext.current = choiceSelector(keys[0], choiceFor(to));
  };

  const phaseOf = (key: string, side: Side): RowPhase =>
    moving.get(key)?.from === side
      ? "leaving"
      : entering.has(key)
        ? "entering"
        : "idle";

  const rowProps = (row: ShoppingRow, side: Side, alone: boolean) => {
    const phase = phaseOf(row.key, side);
    const going = moving.get(row.key);
    const to = (target: Side) => () => move(row, side, target);
    return {
      row,
      side,
      alone,
      phase,
      tour: side === "list" ? tour.get(row.key) : undefined,
      way: going?.way ?? entering.get(row.key) ?? "right",
      buttons:
        side === "list"
          ? [
              { choice: "home", text: "Hemma", run: to("home") },
              { choice: "cart", text: "I korgen", run: to("bought") },
            ]
          : [{ choice: "back", text: "Tillbaka till listan", run: to("list") }],
      directions:
        side === "list"
          ? { right: to("bought"), left: to("home") }
          : side === "bought"
            ? { left: to("list") }
            : { right: to("list") },
      onLeft: (element: HTMLElement) => {
        const focused = document.activeElement;
        if (element.contains(focused))
          focusNeighbour(
            element,
            fallbackFocus.current,
            focused instanceof HTMLElement ? focused.dataset.choice : undefined,
          );
        if (going) left(row.key, going);
      },
      onEntered: () =>
        setEntering((current) => withoutAll(current, [row.key])),
    } satisfies RowProps;
  };

  const section = (side: "bought" | "home", title: string) => {
    const rows = rowsOn(side);
    return (
      <Section
        side={side}
        title={title}
        rows={rows}
        open={openSections.has(side)}
        onToggle={(isOpen) => setSectionOpen(side, isOpen)}
        onAllBack={(button) => moveAllBack(side, button)}
      >
        {(row) => (
          <Row key={row.key} {...rowProps(row, side, rows.length === 1)} />
        )}
      </Section>
    );
  };

  const basket = (
    <BasketRecipes
      plan={plan}
      recipes={recipes}
      open={basketOpen}
      onToggle={setBasketOpen}
      onRemove={removeFromBasket}
    />
  );
  const snackbar = (
    <div className={styles.snackbar} ref={snackbarRef}>
      <UndoSnackbar notice={notice} onUndo={undo} onClose={closeNotice} />
    </div>
  );

  // Also once the last recipe has left the basket: its Ångra is still there.
  if (groups.length === 0)
    return (
      <div className={styles.list} ref={listRef}>
        {basket}
        <p className={styles.status}>Varukorgen är tom.</p>
        {snackbar}
      </div>
    );

  return (
    <div className={styles.list} ref={listRef}>
      {basket}
      <p className={styles.progress} role="status" data-tour="progress" {...viewPart("handla-progress")}>
        <Bumped value={done}>{done}</Bumped> av {total} klara
      </p>
      {open.length === 0 && <AllDone />}
      {open.map((group, index) => (
        <section
          key={group.category}
          className={styles.group}
          // By place, not by name: a category's name has spaces, and an id with one names nothing.
          aria-labelledby={`${groupsId}-${index}`}
          data-group=""
          data-at={group.at ? "" : undefined}
        >
          <h2 id={`${groupsId}-${index}`} className={styles.heading}>
            {group.at && <PinIcon />}
            {group.category}
          </h2>
          <ul className={styles.rows}>
            {group.rows.map((row) => (
              <Row
                key={row.key}
                {...rowProps(row, "list", group.rows.length === 1)}
              />
            ))}
          </ul>
        </section>
      ))}
      {totals.cost > 0 && (
        <div className={styles.totals} data-tour="prices" {...viewPart("handla-total")}>
          <p className={styles.total}>
            {totals.exact ? "Totalt" : "Reavarorna"} {totals.exact ? "" : "≈ "}
            <Bumped value={totals.cost}>{wholeKronor(totals.cost)}</Bumped>
            {totals.saved >= 1 && (
              <span className={styles.muted}>
                {" "}
                · du sparar {totals.exact ? "" : "≈ "}
                {wholeKronor(totals.saved)}
              </span>
            )}
          </p>
          <p className={styles.muted}>
            Kolla priset på hyllan. Kedjornas kampanjdata kan vara fel.
          </p>
        </div>
      )}
      {section("bought", "I korgen")}
      {section("home", "Hemma")}
      {snackbar}
    </div>
  );
}

/**
 * A closed section at the bottom of the list: "I korgen (3)", "Hemma (1)". Open, its rows, and with more than
 * one a button that puts them all back on the list.
 */
function Section({
  side,
  title,
  rows,
  open,
  onToggle,
  onAllBack,
  children,
}: {
  side: Side;
  title: string;
  rows: ShoppingRow[];
  open: boolean;
  onToggle: (open: boolean) => void;
  onAllBack: (button: HTMLElement) => void;
  children: (row: ShoppingRow) => ReactNode;
}) {
  if (rows.length === 0) return null;
  return (
    <details
      className={`${styles.group} ${styles.section}`}
      data-group=""
      open={open}
      onToggle={(event) => onToggle(event.currentTarget.open)}
    >
      <summary className={styles.summary}>
        <span className={styles.heading}>
          {title} ({rows.length})
        </span>
        <span className={styles.chevron} aria-hidden="true" />
      </summary>
      <ul className={styles.rows}>{rows.map(children)}</ul>
      {/* One row has its own button for it. */}
      {rows.length > 1 && (
        <button
          type="button"
          className={`${styles.choice} ${styles.allBack}`}
          data-all={side}
          aria-label={`${title}: alla tillbaka till listan`}
          onClick={(event) => onAllBack(event.currentTarget)}
        >
          <ChoiceIcon choice="back" />
          Alla tillbaka till listan
        </button>
      )}
    </details>
  );
}

/**
 * The recipes the list is for, folded away at the top: "3 recept · 12 matlådor". Open, each recipe with its
 * lunchboxes and a "Ta bort" that takes it out of the basket, and its rows off the list, for a visitor who
 * changes their mind in the store.
 */
function BasketRecipes({
  plan,
  recipes,
  open,
  onToggle,
  onRemove,
}: {
  plan: Plan;
  recipes: readonly Recipe[];
  open: boolean;
  onToggle: (open: boolean) => void;
  onRemove: (recipeId: string, title: string, button: HTMLElement) => void;
}) {
  if (plan.items.length === 0) return null;
  const portions = totalPortions(plan);
  // A recipe that fell out of the week is still the one the basket saved.
  const find = (id: string) =>
    recipes.find((recipe) => recipe.id === id) ?? plan.recipes[id];
  return (
    <details
      className={`${styles.group} ${styles.section}`}
      open={open}
      onToggle={(event) => onToggle(event.currentTarget.open)}
    >
      <summary className={styles.summary} data-basket="">
        <span className={styles.heading}>
          <Bumped value={plan.items.length}>{plan.items.length} recept</Bumped>
          {" · "}
          <Bumped value={portions}>{boxesText(portions)}</Bumped>
        </span>
        <span className={styles.chevron} aria-hidden="true" />
      </summary>
      <ul className={styles.recipes}>
        {plan.items.map(({ recipeId, portions: count }) => {
          const recipe = find(recipeId);
          const title = recipe?.title ?? "Borttaget recept";
          return (
            <li key={recipeId} className={styles.recipe}>
              <span className={styles.thumb} aria-hidden="true">
                {recipe ? recipeEmoji(recipe) : "🍱"}
              </span>
              <span className={styles.recipeText}>
                <span className={styles.recipeTitle}>{title}</span>
                <span className={styles.muted}>{boxesText(count)}</span>
              </span>
              <button
                type="button"
                className={styles.remove}
                data-remove={recipeId}
                aria-label={`Ta bort ${title}`}
                onClick={(event) =>
                  onRemove(recipeId, title, event.currentTarget)
                }
              >
                Ta bort
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** Every row is in the cart or at home: a check that draws itself, and the way to what it all cost. */
function AllDone() {
  return (
    <section className={styles.done} aria-labelledby="all-done">
      <svg className={styles.doneMark} viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="24" />
        <path d="M14.5 24.5 21 31l12.5-13" pathLength={1} />
      </svg>
      <h2 id="all-done" className={styles.doneTitle}>
        Allt klart!
      </h2>
      <Link
        className={styles.primary}
        href="/matlador/klart/"
        transitionTypes={["nav-forward"]}
        data-tour="cost"
      >
        Se vad det kostade
      </Link>
    </section>
  );
}

/** What the field behind the row says for each way it can be swiped, on each side: the same as its buttons. */
const ACTIONS: Record<
  Side,
  Partial<Record<Way, { text: string; choice: Choice }>>
> = {
  list: {
    right: { text: "I korgen", choice: "cart" },
    left: { text: "Hemma", choice: "home" },
  },
  bought: { left: { text: "Tillbaka", choice: "back" } },
  home: { right: { text: "Tillbaka", choice: "back" } },
};

interface RowProps {
  row: ShoppingRow;
  side: Side;
  alone: boolean;
  /** The tour's names for the row (`data-tour`): the first row, the first multi-buy. */
  tour: string | undefined;
  phase: RowPhase;
  /** The way the row slides out, or in. */
  way: Way;
  /** "Hemma" and "I korgen" on the list, "Tillbaka till listan" in a section. */
  buttons: RowButton[];
  directions: Partial<Record<Way, Action>>;
  onLeft: (element: HTMLElement) => void;
  onEntered: () => void;
}

/**
 * The count and the product, what it costs, and under them a button for each place it can go, named with the
 * product for a screen reader ("Fetaost: hemma"). Which recipes it goes into, and what is left over, open with
 * the chevron. Swiping the row does the same as its buttons: to the right into the cart, to the left home, and
 * back the other way.
 */
function Row({
  row,
  side,
  alone,
  phase,
  way,
  buttons,
  directions,
  onLeft,
  onEntered,
  tour,
}: RowProps) {
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const { rowRef, surfaceProps } = useSwipeRow({
    directions,
    travel: way,
    phase,
    alone,
    onLeft,
    onEntered,
  });
  return (
    <li
      ref={rowRef}
      className={styles.row}
      data-side={side}
      data-key={row.key}
      data-phase={phase}
      data-tour={tour}
    >
      <SwipeActions side={side} />
      <div className={styles.surface} {...surfaceProps}>
        <p className={styles.text}>
          <span className={styles.product}>
            {row.packs !== null && (
              <span className={styles.count}>{row.packs} × </span>
            )}
            {row.label}
            {row.pack && <span className={styles.muted}> {row.pack}</span>}
          </span>
          <RowMeta row={row} />
        </p>
        <button
          type="button"
          className={styles.more}
          aria-label={`Mer om ${row.label}`}
          aria-expanded={open}
          aria-controls={moreId}
          onClick={() => setOpen(!open)}
        >
          <span className={styles.chevron} aria-hidden="true" />
        </button>
        <p id={moreId} className={styles.details} hidden={!open}>
          {row.need && `${row.need} till `}
          {row.usedIn.join(", ")}
          {row.leftover && `. ${row.leftover} blir över.`}
        </p>
        <div className={styles.choices}>
          {buttons.map(({ choice, text, run }) => (
            <button
              key={choice}
              type="button"
              className={styles.choice}
              data-choice={choice}
              aria-label={`${row.label}: ${text.toLowerCase()}`}
              onClick={(event) => {
                if (phase === "leaving") return;
                // The choice shows on the button as the row leaves: it fills, and its icon lifts.
                event.currentTarget.dataset.chosen = "";
                bump(event.currentTarget.querySelector("svg"), 1.3);
                run();
              }}
            >
              <ChoiceIcon choice={choice} />
              {text}
            </button>
          ))}
        </div>
      </div>
    </li>
  );
}

/** The fields behind the row, one per way it can be swiped; CSS shows the one for the way it is pulled. */
function SwipeActions({ side }: { side: Side }) {
  return (["right", "left"] as const).map((way) => {
    const action = ACTIONS[side][way];
    if (!action) return null;
    return (
      <span
        key={way}
        className={styles.action}
        data-for={way}
        data-choice={action.choice}
        aria-hidden="true"
      >
        <span className={styles.actionContent}>
          <ChoiceIcon choice={action.choice} />
          {action.text}
        </span>
      </span>
    );
  });
}

/** The brand, the price and the offer, short: a multi-buy says whether the week reaches it. */
function RowMeta({ row }: { row: ShoppingRow }) {
  const until = offerUntil(row.until);
  const { offer } = row;
  const onSale = offer
    ? offer.deal !== "usual"
    : row.price !== null &&
      row.usualPrice !== null &&
      row.usualPrice > row.price;
  // A multi-buy's own text is its price; a single pack's price only when it is bought at the usual price.
  const price = offer ? (offer.deal === "usual" ? row.price : null) : row.price;
  const deal = offer && dealText(offer, row.packs);
  return (
    <span className={styles.meta}>
      {row.brand && <span>{row.brand}</span>}
      {price !== null && <span>{formatPrice(price)}</span>}
      {onSale && <span className={styles.tag}>Rea</span>}
      {row.member && <MemberPrice member={row.member} />}
      {offer && <span>{offer.label}</span>}
      {deal && <span className={styles.deal}>{deal}</span>}
      {until && <span>t.o.m. {until}</span>}
      {row.packs === null && row.need && <span>{row.need}</span>}
    </span>
  );
}

/** "Stammispris 99,00 kr": what only members pay, beside the price everyone pays that the row counts. */
function MemberPrice({ member }: { member: NonNullable<ShoppingRow["member"]> }) {
  return (
    <span>
      <span className={styles.tag}>{member.name}</span> {formatPrice(member.price)}
    </span>
  );
}

/** Whether the multi-buy pays for what the week needs, in a few words; nothing when the week takes it whole. */
function dealText(offer: RowOffer, packs: number | null): string | null {
  switch (offer.deal) {
    case "deal":
      return null;
    case "bundle":
      return `Ta ${packs}, billigare än ${offer.need ?? 1} styck`;
    case "usual":
      return offer.need === null
        ? "Ordinarie pris"
        : `Du behöver ${offer.need}, ordinarie pris`;
    case "unpriced":
      return `Ta ${packs}, styckpriset saknas`;
  }
}

const ICONS: Record<Choice, ReactNode> = {
  // A house.
  home: <path d="M3.5 11.5 12 4.5l8.5 7M6 10v9.5h12V10" />,
  // A basket with its handle.
  cart: (
    <path d="M2.5 9.5h19M4.5 9.5l1.6 9.1a1.5 1.5 0 0 0 1.5 1.2h8.8a1.5 1.5 0 0 0 1.5-1.2l1.6-9.1M8.5 9.5 11 4.5M15.5 9.5 13 4.5M10 13v3.5M14 13v3.5" />
  ),
  // An arrow turning back.
  back: <path d="M9 14 4 9l5-5M4 9h10.5a5 5 0 0 1 0 10H11" />,
};

/** A map pin: an extra store near the chosen one, by its group's name. */
function PinIcon() {
  return (
    <svg className={styles.pin} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 21s-6.5-6.1-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.9 12 21 12 21Z" />
      <circle cx="12" cy="9.8" r="2.4" />
    </svg>
  );
}

/** A house for home, a basket for the cart, an arrow back to the list: on the buttons and behind the row. */
function ChoiceIcon({ choice }: { choice: Choice }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[choice]}
    </svg>
  );
}

/**
 * What the tour points at on the list: its first row ("row") and its first multi-buy ("multibuy"), by key. Not
 * a row on its way off the list: once it is gone the tour would jump, and scroll, to another.
 */
function tourTargets(
  open: ShoppingGroup[],
  leaving: ReadonlyMap<string, Side>,
): Map<string, string> {
  const rows = open
    .flatMap((group) => group.rows)
    .filter((row) => leaving.get(row.key) !== "list");
  const names = new Map<string, string>();
  const name = (key: string | undefined, value: string) =>
    key && names.set(key, [names.get(key), value].filter(Boolean).join(" "));
  name(rows[0]?.key, "row");
  name(rows.find((row) => row.offer)?.key, "multibuy");
  return names;
}

function withoutAll<K, V>(
  map: ReadonlyMap<K, V>,
  keys: readonly K[],
): ReadonlyMap<K, V> {
  if (!keys.some((key) => map.has(key))) return map;
  const next = new Map(map);
  keys.forEach((key) => next.delete(key));
  return next;
}

function withAll<K, V>(
  map: ReadonlyMap<K, V>,
  keys: readonly K[],
  value: V,
): ReadonlyMap<K, V> {
  const next = new Map(map);
  keys.forEach((key) => next.set(key, value));
  return next;
}

/** Where the focus goes when nothing in the list is left to take it: the view's title. */
const TITLE = "title";

/** A basket recipe's "Ta bort" in the summary at the top. */
function removeSelector(recipeId: string): string {
  return `button[data-remove="${CSS.escape(recipeId)}"]`;
}

/** A row's button by its choice, or its first button when it has none such (a row in a section). */
function choiceSelector(key: string, choice: Choice): string {
  const row = `li[data-key="${CSS.escape(key)}"]`;
  return `${row} button[data-choice="${choice}"], ${row} button[data-choice="back"]`;
}

/**
 * A row leaving with the focus hands it to the same button on the next row of its side, or the one before, so
 * the keyboard stays in the list and can go on down it. With none left the focus goes to the fallback.
 */
function focusNeighbour(
  leaving: HTMLElement,
  fallback: HTMLElement | null,
  choice: string | undefined,
) {
  const rows = [
    ...document.querySelectorAll<HTMLElement>(
      `li[data-side="${leaving.dataset.side}"]`,
    ),
  ].filter((row) => row === leaving || row.dataset.phase !== "leaving");
  const at = rows.indexOf(leaving);
  const next = rows[at + 1] ?? rows[at - 1];
  const button =
    next?.querySelector<HTMLElement>(`button[data-choice="${choice}"]`) ??
    next?.querySelector<HTMLElement>("button[data-choice]");
  (button ?? fallback)?.focus();
}
