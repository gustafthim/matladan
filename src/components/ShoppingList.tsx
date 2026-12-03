"use client";

import Link from "next/link";
import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { formatPrice, offerUntil } from "@/lib/offers/format";
import { setChecked, setHome, type Plan } from "@/lib/plan/plan";
import {
  arrangeList,
  shoppingList,
  weekTotals,
  type RowOffer,
  type ShoppingGroup,
  type ShoppingRow,
  type Side,
} from "@/lib/plan/shopping";
import { useStorePlan } from "@/lib/plan/usePlan";
import { tourEvent } from "@/lib/tour/useTour";
import { wholeKronor } from "@/lib/recipes/price";
import type { SelectedStore } from "@/lib/stores/selection";
import type { Side as Way } from "@/lib/swipe";
import { useWeek } from "@/lib/useWeek";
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

/** The week's shopping list, to tick off in the store. */
export function ShoppingListView() {
  return (
    <StoreRequired>{(store) => <ShoppingList store={store} />}</StoreRequired>
  );
}

function ShoppingList({ store }: { store: SelectedStore }) {
  const { state, retry } = useWeek(store);
  const { plan, update } = useStorePlan(store);
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <section className={styles.view} aria-labelledby="shopping-title">
      <h1
        id="shopping-title"
        className={styles.title}
        ref={titleRef}
        tabIndex={-1}
      >
        Handla
      </h1>
      {state.status === "loading" && (
        <p className={styles.status} role="status">
          Hämtar veckan…
        </p>
      )}
      {state.status === "error" && (
        <div role="alert" className={styles.status}>
          <p>Kunde inte hämta veckan. {state.message}</p>
          <button type="button" className={styles.retry} onClick={retry}>
            Försök igen
          </button>
        </div>
      )}
      {state.status === "ready" && (
        <List
          plan={plan}
          update={update}
          groups={shoppingList(plan, state.week.recipes, state.week.pantry)}
          fallbackFocus={titleRef}
        />
      )}
    </section>
  );
}

/** The plan with the row on that side: on the list, in the cart or at home. */
function placeRow(plan: Plan, key: string, side: Side): Plan {
  if (side === "bought") return setChecked(plan, key, true);
  if (side === "home") return setHome(plan, key, true);
  return setHome(setChecked(plan, key, false), key, false);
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

/**
 * What is left to buy, by category, then what is in the cart ("I korgen") and what is at home ("Hemma").
 * A swipe to the right, or a tick, puts a row in the cart; a swipe to the left, or "Hemma" under the row's
 * details, puts it at home, out of the week's cost. Each comes with an undo, and a swipe the other way in
 * its section puts it back.
 */
function List({
  plan,
  update,
  groups,
  fallbackFocus,
}: {
  plan: Plan;
  update: Update;
  groups: ShoppingGroup[];
  fallbackFocus: RefObject<HTMLElement | null>;
}) {
  const [moving, setMoving] = useState<ReadonlyMap<string, Move>>(new Map());
  const [entering, setEntering] = useState<ReadonlyMap<string, Way>>(
    new Map(),
  );
  const [notice, setNotice] = useState<
    (Notice & { key: string; from: Side; to: Side }) | null
  >(null);
  const snackbarRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  if (groups.length === 0)
    return <p className={styles.status}>Varukorgen är tom.</p>;

  const leaving = new Map([...moving].map(([key, { from }]) => [key, from]));
  const { open, bought, home, done, total } = arrangeList(
    groups,
    plan,
    leaving,
  );
  const totals = weekTotals(groups, plan.home);
  const tour = tourTargets(open);

  const closeNotice = () =>
    setNotice((current) => current && { ...current, open: false });

  /** Saved at once, then the row slides away from where it was. */
  const move = (row: ShoppingRow, from: Side, to: Side) => {
    update((next) => placeRow(next, row.key, to));
    if (to !== "list") tourEvent(to === "home" ? "home" : "cart");
    setMoving((current) =>
      new Map(current).set(row.key, { from, to, way: wayOf(from, to) }),
    );
    setEntering((current) => without(current, row.key));
    if (to !== "list")
      setNotice({
        id: (notice?.id ?? 0) + 1,
        key: row.key,
        from,
        to,
        text: `${row.label} ${to === "home" ? "hemma" : "i korgen"}`,
        open: true,
      });
    else if (notice?.key === row.key) closeNotice();
  };

  const left = (key: string, { from, to }: Move) => {
    setMoving((current) => without(current, key));
    if (to === "list")
      setEntering((current) => new Map(current).set(key, entryOf(from)));
  };

  const undo = () => {
    if (!notice?.open) return;
    const { key, from, to } = notice;
    const hadFocus =
      snackbarRef.current?.contains(document.activeElement) ?? false;
    update((next) => placeRow(next, key, from));
    // A row still on its way out turns around; one already gone comes back in.
    setMoving((current) => without(current, key));
    setEntering((current) => new Map(current).set(key, entryOf(to)));
    closeNotice();
    // Ångra goes with the bar: the focus moves on to the row it brought back.
    if (hadFocus)
      requestAnimationFrame(() => checkboxOf(listRef.current, key)?.focus());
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
      // Ticked from the tap on, while the row slides away into the cart.
      inCart: phase === "leaving" ? going?.to === "bought" : side === "bought",
      onTick: to(side === "bought" ? "list" : "bought"),
      onHome:
        side === "list" ? to("home") : side === "home" ? to("list") : null,
      directions:
        side === "list"
          ? { right: to("bought"), left: to("home") }
          : side === "bought"
            ? { left: to("list") }
            : { right: to("list") },
      onLeft: (element: HTMLElement) => {
        if (element.contains(document.activeElement))
          focusNeighbour(element, fallbackFocus.current);
        if (going) left(row.key, going);
      },
      onEntered: () => setEntering((current) => without(current, row.key)),
    };
  };

  return (
    <div className={styles.list} ref={listRef}>
      <p className={styles.progress} role="status">
        {done} av {total} klara
      </p>
      {open.length === 0 && <AllDone />}
      {open.map((group) => (
        <section
          key={group.category}
          className={styles.group}
          aria-labelledby={`group-${group.category}`}
          data-group=""
        >
          <h2 id={`group-${group.category}`} className={styles.heading}>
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
        <div className={styles.totals} data-tour="prices">
          <p className={styles.total}>
            {totals.exact ? "Totalt" : "Reavarorna"} {totals.exact ? "" : "≈ "}
            {wholeKronor(totals.cost)}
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
      <Section title="I korgen" rows={bought}>
        {(row) => (
          <Row
            key={row.key}
            {...rowProps(row, "bought", bought.length === 1)}
          />
        )}
      </Section>
      <Section title="Hemma" rows={home}>
        {(row) => (
          <Row key={row.key} {...rowProps(row, "home", home.length === 1)} />
        )}
      </Section>
      <div className={styles.snackbar} ref={snackbarRef}>
        <UndoSnackbar notice={notice} onUndo={undo} onClose={closeNotice} />
      </div>
    </div>
  );
}

/** A closed section at the bottom of the list: "I korgen (3)", "Hemma (1)". */
function Section({
  title,
  rows,
  children,
}: {
  title: string;
  rows: ShoppingRow[];
  children: (row: ShoppingRow) => ReactNode;
}) {
  if (rows.length === 0) return null;
  return (
    <details className={`${styles.group} ${styles.section}`} data-group="">
      <summary className={styles.summary}>
        <span className={styles.heading}>
          {title} ({rows.length})
        </span>
        <span className={styles.chevron} aria-hidden="true" />
      </summary>
      <ul className={styles.rows}>{rows.map(children)}</ul>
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
      >
        Se vad det kostade
      </Link>
    </section>
  );
}

type Icon = "check" | "home" | "back";

/** What the field behind the row says for each way it can be swiped, on each side. */
const ACTIONS: Record<Side, Partial<Record<Way, { text: string; icon: Icon }>>> = {
  list: {
    right: { text: "I korgen", icon: "check" },
    left: { text: "Hemma", icon: "home" },
  },
  bought: { left: { text: "Tillbaka", icon: "back" } },
  home: { right: { text: "Tillbaka", icon: "back" } },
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
  inCart: boolean;
  onTick: () => void;
  /** "Hemma" on the list, "Tillbaka till listan" at home; null in the cart. */
  onHome: (() => void) | null;
  directions: Partial<Record<Way, Action>>;
  onLeft: (element: HTMLElement) => void;
  onEntered: () => void;
}

/**
 * The count and the product on the checkbox's label, so ticking it confirms how many packs are in the cart.
 * Which recipes it goes into, and what is left over, open below it, with "Hemma". Swiping the row does the
 * same: to the right into the cart, to the left home, and back the other way.
 */
function Row({
  row,
  side,
  alone,
  phase,
  way,
  inCart,
  onTick,
  onHome,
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
        <label className={styles.label}>
          <input
            type="checkbox"
            className={styles.checkbox}
            checked={inCart}
            onChange={() => phase !== "leaving" && onTick()}
          />
          <span className={styles.text}>
            <span className={styles.product}>
              {row.packs !== null && (
                <span className={styles.count}>{row.packs} × </span>
              )}
              {row.label}
              {row.pack && <span className={styles.muted}> {row.pack}</span>}
            </span>
            <RowMeta row={row} />
          </span>
        </label>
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
        <div id={moreId} className={styles.details} hidden={!open}>
          <p>
            {row.need && `${row.need} till `}
            {row.usedIn.join(", ")}
            {row.leftover && `. ${row.leftover} blir över.`}
          </p>
          {onHome && (
            <button
              type="button"
              className={styles.homeButton}
              onClick={() => phase !== "leaving" && onHome()}
            >
              {side === "list" && <ActionIcon icon="home" />}
              {side === "list" ? "Hemma" : "Tillbaka till listan"}
            </button>
          )}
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
        data-icon={action.icon}
        aria-hidden="true"
      >
        <span className={styles.actionContent}>
          <ActionIcon icon={action.icon} />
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
      {offer && <span>{offer.label}</span>}
      {deal && <span className={styles.deal}>{deal}</span>}
      {until && <span>t.o.m. {until}</span>}
      {row.packs === null && row.need && <span>{row.need}</span>}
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

/** A tick for the cart, a house for home, an arrow back to the list. */
function ActionIcon({ icon }: { icon: Icon }) {
  if (icon === "home")
    return (
      <svg className={styles.house} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3.5 11.5 12 4.5l8.5 7M6 10v9.5h12V10" />
      </svg>
    );
  return (
    <span
      className={icon === "check" ? styles.actionCheck : styles.actionBack}
      aria-hidden="true"
    />
  );
}

/** What the tour points at on the list: its first row ("row") and its first multi-buy ("multibuy"), by key. */
function tourTargets(open: ShoppingGroup[]): Map<string, string> {
  const rows = open.flatMap((group) => group.rows);
  const names = new Map<string, string>();
  const name = (key: string | undefined, value: string) =>
    key && names.set(key, [names.get(key), value].filter(Boolean).join(" "));
  name(rows[0]?.key, "row");
  name(rows.find((row) => row.offer)?.key, "multibuy");
  return names;
}

function without<K, V>(map: ReadonlyMap<K, V>, key: K): ReadonlyMap<K, V> {
  if (!map.has(key)) return map;
  const next = new Map(map);
  next.delete(key);
  return next;
}

function checkboxOf(
  root: HTMLElement | null,
  key: string,
): HTMLInputElement | null {
  return (
    root?.querySelector<HTMLInputElement>(
      `li[data-key="${CSS.escape(key)}"] input[type="checkbox"]`,
    ) ?? null
  );
}

/**
 * A row leaving with the focus hands it to the next row on its side, or the one before, so the keyboard stays
 * in the list. With none left the focus goes to the fallback.
 */
function focusNeighbour(leaving: HTMLElement, fallback: HTMLElement | null) {
  const rows = [
    ...document.querySelectorAll<HTMLElement>(
      `li[data-side="${leaving.dataset.side}"]`,
    ),
  ].filter((row) => row === leaving || row.dataset.phase !== "leaving");
  const at = rows.indexOf(leaving);
  const next = rows[at + 1] ?? rows[at - 1];
  (
    next?.querySelector<HTMLElement>('input[type="checkbox"]') ?? fallback
  )?.focus();
}
