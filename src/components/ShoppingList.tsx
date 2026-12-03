"use client";

import Link from "next/link";
import { useId, useRef, useState, type RefObject } from "react";
import { formatPrice, offerUntil } from "@/lib/offers/format";
import { setChecked, type Plan } from "@/lib/plan/plan";
import {
  arrangeList,
  shoppingList,
  weekTotals,
  type ShoppingGroup,
  type ShoppingRow,
} from "@/lib/plan/shopping";
import { useStorePlan } from "@/lib/plan/usePlan";
import { wholeKronor } from "@/lib/recipes/price";
import type { SelectedStore } from "@/lib/stores/selection";
import { useWeek } from "@/lib/useWeek";
import styles from "./ShoppingList.module.css";
import { StoreRequired } from "./StoreRequired";
import { UndoSnackbar, type Notice } from "./UndoSnackbar";
import { useSwipeRow, type RowPhase } from "./useSwipeRow";

/** Where a row is: still to buy on the list, or bought, under "Handlat". */
type Side = "list" | "bought";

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
      <Link
        className={styles.back}
        href="/matlador/vecka/"
        transitionTypes={["nav-back"]}
      >
        ← Veckan
      </Link>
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

/**
 * What is left to buy, by category, and what is bought, under "Handlat". Swiping a row or ticking it moves it
 * there, with an undo; ticking it off again there, or swiping it back, puts it back in its category.
 */
function List({
  plan,
  update,
  groups,
  fallbackFocus,
}: {
  plan: Plan;
  update: (change: (plan: Plan) => Plan) => void;
  groups: ShoppingGroup[];
  fallbackFocus: RefObject<HTMLElement | null>;
}) {
  const [leaving, setLeaving] = useState<ReadonlyMap<string, Side>>(new Map());
  const [entering, setEntering] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<(Notice & { key: string }) | null>(null);
  const snackbarRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  if (groups.length === 0)
    return <p className={styles.status}>Varukorgen är tom.</p>;

  const { open, bought, done, total } = arrangeList(
    groups,
    plan.checked,
    leaving,
  );
  const totals = weekTotals(groups);

  const closeNotice = () =>
    setNotice((current) => current && { ...current, open: false });

  /** Ticked off on the list (bought) or on "Handlat" (back to buy): saved at once, then it slides away. */
  const move = (row: ShoppingRow, from: Side) => {
    update((next) => setChecked(next, row.key, from === "list"));
    setLeaving((current) => new Map(current).set(row.key, from));
    setEntering((current) => without(current, row.key));
    if (from === "list")
      setNotice({
        id: (notice?.id ?? 0) + 1,
        key: row.key,
        text: `${row.label} handlad`,
        open: true,
      });
    else if (notice?.key === row.key) closeNotice();
  };

  const left = (key: string, from: Side) => {
    setLeaving((current) => {
      const next = new Map(current);
      next.delete(key);
      return next;
    });
    if (from === "bought") setEntering((current) => new Set(current).add(key));
  };

  const undo = () => {
    if (!notice?.open) return;
    const { key } = notice;
    const hadFocus =
      snackbarRef.current?.contains(document.activeElement) ?? false;
    update((next) => setChecked(next, key, false));
    left(key, "list");
    setEntering((current) => new Set(current).add(key));
    closeNotice();
    // Ångra goes with the bar: the focus moves on to the row it brought back.
    if (hadFocus)
      requestAnimationFrame(() => checkboxOf(listRef.current, key)?.focus());
  };

  const phaseOf = (key: string, side: Side): RowPhase =>
    leaving.get(key) === side
      ? "leaving"
      : side === "list" && entering.has(key)
        ? "entering"
        : "idle";

  const rowProps = (row: ShoppingRow, side: Side, alone: boolean) => ({
    row,
    side,
    alone,
    phase: phaseOf(row.key, side),
    onMove: () => move(row, side),
    onLeft: (element: HTMLElement) => {
      if (element.contains(document.activeElement))
        focusNeighbour(element, fallbackFocus.current);
      left(row.key, side);
    },
    onEntered: () => setEntering((current) => without(current, row.key)),
  });

  return (
    <div className={styles.list} ref={listRef}>
      <p className={styles.progress} role="status">
        {done} av {total} klara
      </p>
      {open.length === 0 && (
        <p className={styles.done}>
          <span className={styles.doneMark} aria-hidden="true" />
          Allt handlat
        </p>
      )}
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
      )}
      {bought.length > 0 && (
        <details className={`${styles.group} ${styles.bought}`} data-group="">
          <summary className={styles.summary}>
            <span className={styles.heading}>Handlat ({bought.length})</span>
            <span className={styles.chevron} aria-hidden="true" />
          </summary>
          <ul className={styles.rows}>
            {bought.map((row) => (
              <Row
                key={row.key}
                {...rowProps(row, "bought", bought.length === 1)}
              />
            ))}
          </ul>
        </details>
      )}
      <div className={styles.snackbar} ref={snackbarRef}>
        <UndoSnackbar notice={notice} onUndo={undo} onClose={closeNotice} />
      </div>
    </div>
  );
}

/**
 * The count and the product on the checkbox's label, so ticking it confirms how many packs are in the cart.
 * Which recipes it goes into, and what is left over, open below it. Swiping the row does what the checkbox
 * does: to the right on the list (bought), back to the left under "Handlat".
 */
function Row({
  row,
  side,
  alone,
  phase,
  onMove,
  onLeft,
  onEntered,
}: {
  row: ShoppingRow;
  side: Side;
  alone: boolean;
  phase: RowPhase;
  onMove: () => void;
  onLeft: (element: HTMLElement) => void;
  onEntered: () => void;
}) {
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const { rowRef, surfaceProps } = useSwipeRow({
    direction: side === "list" ? 1 : -1,
    phase,
    alone,
    onCommit: onMove,
    onLeft,
    onEntered,
  });
  const until = offerUntil(row.until);
  const onSale =
    row.price !== null && row.usualPrice !== null && row.usualPrice > row.price;
  // Ticked from the tap on, while the row slides away.
  const checked = side === "bought" ? phase !== "leaving" : phase === "leaving";
  return (
    <li
      ref={rowRef}
      className={styles.row}
      data-side={side}
      data-key={row.key}
      data-phase={phase}
    >
      <span className={styles.action} aria-hidden="true">
        {side === "list" ? "Handlat" : "Tillbaka"}
        <span
          className={side === "list" ? styles.actionCheck : styles.actionBack}
        />
      </span>
      <div className={styles.surface} {...surfaceProps}>
        <label className={styles.label}>
          <input
            type="checkbox"
            className={styles.checkbox}
            checked={checked}
            onChange={() => phase !== "leaving" && onMove()}
          />
          <span className={styles.text}>
            <span className={styles.product}>
              {row.packs !== null && (
                <span className={styles.count}>{row.packs} × </span>
              )}
              {row.label}
              {row.pack && <span className={styles.muted}> {row.pack}</span>}
            </span>
            <span className={styles.meta}>
              {row.brand && <span>{row.brand}</span>}
              {row.price !== null && <span>{formatPrice(row.price)}</span>}
              {onSale && <span className={styles.tag}>Rea</span>}
              {until && <span>t.o.m. {until}</span>}
              {row.packs === null && row.need && <span>{row.need}</span>}
            </span>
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
        <p id={moreId} className={styles.details} hidden={!open}>
          {row.need && `${row.need} till `}
          {row.usedIn.join(", ")}
          {row.leftover && `. ${row.leftover} blir över.`}
        </p>
      </div>
    </li>
  );
}

function without<T>(set: ReadonlySet<T>, value: T): ReadonlySet<T> {
  if (!set.has(value)) return set;
  const next = new Set(set);
  next.delete(value);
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
