"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { formatPrice, offerUntil } from "@/lib/offers/format";
import { toggleChecked, type Plan } from "@/lib/plan/plan";
import {
  shoppingList,
  weekTotals,
  type ShoppingRow,
} from "@/lib/plan/shopping";
import { useStorePlan } from "@/lib/plan/usePlan";
import { wholeKronor } from "@/lib/recipes/price";
import type { SelectedStore } from "@/lib/stores/selection";
import { useWeek } from "@/lib/useWeek";
import styles from "./ShoppingList.module.css";
import { StoreRequired } from "./StoreRequired";

/** The week's shopping list, to tick off in the store. */
export function ShoppingListView() {
  return (
    <StoreRequired>{(store) => <ShoppingList store={store} />}</StoreRequired>
  );
}

function ShoppingList({ store }: { store: SelectedStore }) {
  const { state, retry } = useWeek(store);
  const { plan, update } = useStorePlan(store);

  return (
    <section className={styles.view} aria-labelledby="shopping-title">
      <Link
        className={styles.back}
        href="/matlador/vecka/"
        transitionTypes={["nav-back"]}
      >
        ← Veckan
      </Link>
      <h1 id="shopping-title" className={styles.title}>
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
          onToggle={(key) => update((next) => toggleChecked(next, key))}
          groups={shoppingList(plan, state.week.recipes, state.week.pantry)}
        />
      )}
    </section>
  );
}

function List({
  plan,
  groups,
  onToggle,
}: {
  plan: Plan;
  groups: ReturnType<typeof shoppingList>;
  onToggle: (key: string) => void;
}) {
  if (groups.length === 0)
    return <p className={styles.status}>Varukorgen är tom.</p>;

  const rows = groups.flatMap((group) => group.rows);
  const done = rows.filter((row) => plan.checked.includes(row.key)).length;
  const totals = weekTotals(groups);
  return (
    <>
      <p className={styles.progress} role="status">
        {done} av {rows.length} klara
      </p>
      {groups.map((group) => (
        <section
          key={group.category}
          className={styles.group}
          aria-labelledby={`group-${group.category}`}
        >
          <h2 id={`group-${group.category}`} className={styles.heading}>
            {group.category}
          </h2>
          <ul className={styles.rows}>
            {group.rows.map((row) => (
              <Row
                key={row.key}
                row={row}
                checked={plan.checked.includes(row.key)}
                onToggle={() => onToggle(row.key)}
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
    </>
  );
}

/**
 * The count and the product on the checkbox's label, so ticking it confirms how many packs are in the cart.
 * Which recipes it goes into, and what is left over, open below it.
 */
function Row({
  row,
  checked,
  onToggle,
}: {
  row: ShoppingRow;
  checked: boolean;
  onToggle: () => void;
}) {
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const until = offerUntil(row.until);
  const onSale =
    row.price !== null && row.usualPrice !== null && row.usualPrice > row.price;
  return (
    <li className={styles.row} data-checked={checked ? "" : undefined}>
      <label className={styles.label}>
        <input
          type="checkbox"
          className={styles.checkbox}
          checked={checked}
          onChange={onToggle}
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
    </li>
  );
}
