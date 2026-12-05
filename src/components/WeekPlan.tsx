"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  assignSlot,
  DAYS,
  EMPTY_PLAN,
  fillWeek,
  MEALS,
  placed,
  portionsOf,
  remaining,
  setPortions,
  SLOTS,
  totalPortions,
  type Plan,
  type SlotId,
  weekDates,
} from "@/lib/plan/plan";
import { boxesText, leftoverUses, type LeftoverUse } from "@/lib/plan/leftovers";
import { removeRecipe } from "@/lib/plan/removal";
import {
  shoppingList,
  weekTotals,
  type ShoppingGroup,
  type WeekTotals,
} from "@/lib/plan/shopping";
import { useBumpOnChange } from "@/lib/motion/feedback";
import { useDetours } from "@/lib/plan/useDetours";
import { useStorePlan } from "@/lib/plan/usePlan";
import type { Pantry } from "@/lib/offers/ingredients";
import type { Recipe } from "@/lib/recipes/client";
import { recipeEmoji } from "@/lib/recipes/emoji";
import { cookHref, recipeHref } from "@/lib/recipes/href";
import type { SelectedStore } from "@/lib/stores/selection";
import { useBasketWeek } from "@/lib/useWeek";
import { wholeKronor } from "@/lib/recipes/price";
import { ErrorNotice } from "./ErrorNotice";
import { PickerChoice, pickerClass, quietChoiceClass } from "./Picker";
import { PortionStepper } from "./PortionStepper";
import { StoreRequired } from "./StoreRequired";
import styles from "./WeekPlan.module.css";

type Update = (change: (plan: Plan) => Plan) => void;

/** The week's plan: what it costs, the days, the basket, and the way to the shopping list. */
export function WeekPlanView() {
  return <StoreRequired>{(store) => <WeekPlan store={store} />}</StoreRequired>;
}

function WeekPlan({ store }: { store: SelectedStore }) {
  const { plan, update } = useStorePlan(store);
  const { state, retry } = useBasketWeek(store, plan);
  const { extra } = useDetours(store);

  return (
    <section className={styles.view} aria-labelledby="week-title">
      <h1 id="week-title" className={styles.title}>
        Veckan
      </h1>
      {state.status === "loading" && (
        <p className={styles.status} role="status">
          Hämtar veckan…
        </p>
      )}
      {state.status === "error" && (
        <ErrorNotice surface="week" failure={state.failure} onRetry={retry} />
      )}
      {state.status === "ready" &&
        (plan.items.length === 0 ? (
          <EmptyBasket />
        ) : (
          <PlannedWeek
            plan={plan}
            update={update}
            recipes={state.week.recipes}
            pantry={state.week.pantry}
            groups={shoppingList(plan, state.week.recipes, state.week.pantry, extra)}
          />
        ))}
    </section>
  );
}

function EmptyBasket() {
  return (
    <div className={styles.status}>
      <p>Varukorgen är tom.</p>
      <Link
        className={styles.primary}
        href="/matlador/"
        transitionTypes={["nav-back"]}
      >
        Välj matlådor
      </Link>
    </div>
  );
}

interface PlannedWeekProps {
  plan: Plan;
  update: Update;
  recipes: readonly Recipe[];
  pantry: Pantry;
  groups: ShoppingGroup[];
}

function PlannedWeek({ plan, update, recipes, pantry, groups }: PlannedWeekProps) {
  const inWeek = (id: string) => recipes.find((recipe) => recipe.id === id);
  // A recipe that fell out of the week is still the one the basket saved.
  const find = (id: string) => inWeek(id) ?? plan.recipes[id];
  return (
    <>
      <Summary
        totals={weekTotals(groups, plan.home)}
        portions={totalPortions(plan)}
      />
      <Calendar plan={plan} update={update} find={find} />
      <Basket
        plan={plan}
        update={update}
        find={find}
        inWeek={inWeek}
        onRemove={(id) => update((next) => removeRecipe(next, id, recipes, pantry))}
      />
      <Shared
        groups={groups}
        home={plan.home}
        uses={leftoverUses(plan, recipes, pantry)}
        update={update}
      />
      <div className={styles.actions}>
        <Link
          className={styles.primary}
          href="/matlador/handla/"
          transitionTypes={["nav-forward"]}
        >
          Handla
        </Link>
        <button
          type="button"
          className={styles.secondary}
          onClick={() =>
            window.confirm("Töm veckan?") && update(() => EMPTY_PLAN)
          }
        >
          Töm veckan
        </button>
      </div>
    </>
  );
}

/** What the week costs and saves: exact in demo mode, the offers alone with real data. */
function Summary({
  totals,
  portions,
}: {
  totals: WeekTotals;
  portions: number;
}) {
  if (totals.cost === 0) return null;
  const about = totals.exact ? "" : "≈ ";
  return (
    <dl className={styles.summary} aria-label="Veckans kostnad">
      <div className={styles.figure}>
        <dt>{totals.exact ? "Veckan kostar" : "Reavarorna kostar"}</dt>
        <dd className={styles.big}>
          {about}
          {wholeKronor(totals.cost)}
        </dd>
      </div>
      {totals.saved >= 1 && (
        <div className={styles.figure}>
          <dt>Du sparar</dt>
          <dd className={styles.big}>
            {about}
            {wholeKronor(totals.saved)}
          </dd>
        </div>
      )}
      {totals.exact && (
        <div className={styles.figure}>
          <dt>Per matlåda</dt>
          <dd className={styles.big}>{wholeKronor(totals.cost / portions)}</dd>
        </div>
      )}
    </dl>
  );
}

type Find = (id: string) => Recipe | undefined;

/**
 * The week as a calendar: Monday to Sunday side by side, this week's dates and today marked, lunch above
 * dinner in each day. Each slot picks one of the basket's lunchboxes.
 */
function Calendar({
  plan,
  update,
  find,
}: {
  plan: Plan;
  update: Update;
  find: Find;
}) {
  const [today] = useState(() => new Date());
  const dates = weekDates(today);
  const daysRef = useRef<HTMLOListElement>(null);
  // Where the week scrolls sideways (a phone), it opens on today, as a calendar does.
  useEffect(() => {
    const days = daysRef.current;
    const current = days?.querySelector<HTMLElement>("[data-today]");
    if (!days || !current) return;
    const offset = current.getBoundingClientRect().left - days.getBoundingClientRect().left;
    days.scrollLeft += offset - parseFloat(getComputedStyle(days).scrollPaddingInlineStart || "0");
  }, []);
  const total = totalPortions(plan);
  const out = plan.items.reduce(
    (sum, item) => sum + placed(plan, item.recipeId),
    0,
  );
  const canFill = out < total && SLOTS.some((slot) => !plan.slots[slot]);

  return (
    <section className={styles.card} aria-labelledby="calendar-title" data-tour="calendar">
      <div className={styles.cardHead}>
        <h2 id="calendar-title" className={styles.heading}>
          Kalender
        </h2>
        <span className={styles.muted} role="status">
          {out} av {total} utlagda
        </span>
      </div>
      <ol className={styles.days} ref={daysRef}>
        {DAYS.map((day, index) => (
          <li
            key={day.id}
            className={styles.day}
            data-today={sameDay(dates[index], today) ? "" : undefined}
          >
            <span className={styles.dayHead}>
              <span className={styles.dayName}>{day.short}</span>
              <span className={styles.date}>{dates[index].getDate()}</span>
            </span>
            {MEALS.map((meal) => (
              <Slot
                key={meal.id}
                slot={`${day.id}-${meal.id}`}
                label={`${day.label} ${meal.label.toLowerCase()}`}
                meal={meal.label}
                plan={plan}
                update={update}
                find={find}
              />
            ))}
          </li>
        ))}
      </ol>
      {canFill && (
        <button
          type="button"
          className={styles.secondary}
          onClick={() => update(fillWeek)}
        >
          Fyll veckan
        </button>
      )}
    </section>
  );
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

interface SlotProps {
  slot: SlotId;
  label: string;
  /** "Lunch" or "Middag", shown at the top of the slot. */
  meal: string;
  plan: Plan;
  update: Update;
  find: Find;
}

/**
 * A calendar cell with the lunchbox's emoji and name. An invisible select covers it, so a screen reader hears a
 * plain select and a tap opens its list: cream glass where the browser lets us style it (Picker), the phone's
 * own picker elsewhere. A recipe with no lunchbox left can't be picked.
 */
function Slot({ slot, label, meal, plan, update, find }: SlotProps) {
  const current = plan.slots[slot] ?? "";
  const recipe = current ? find(current) : undefined;
  // A meal set in the cell, or taken out, settles in with a small lift.
  const face = useBumpOnChange<HTMLSpanElement>(current, 1.06);
  return (
    <span className={styles.slot} data-filled={current ? "" : undefined}>
      <span ref={face} className={styles.face} aria-hidden="true">
        <span className={styles.meal}>{meal}</span>
        {current ? (
          <>
            <span className={styles.emoji}>
              {recipe ? recipeEmoji(recipe) : "🍱"}
            </span>
            <span className={styles.slotTitle}>
              {recipe?.title ?? "Borttaget recept"}
            </span>
          </>
        ) : (
          <span className={styles.add}>+</span>
        )}
      </span>
      <SlotPicker
        slot={slot}
        label={label}
        current={current}
        plan={plan}
        update={update}
        find={find}
      />
    </span>
  );
}

function SlotPicker({
  slot,
  label,
  current,
  plan,
  update,
  find,
}: Omit<SlotProps, "meal"> & { current: string }) {
  return (
    <select
      className={`${styles.picker} ${pickerClass}`}
      aria-label={label}
      value={current}
      onChange={(event) =>
        update((next) => assignSlot(next, slot, event.target.value || null))
      }
    >
      <option value="" className={quietChoiceClass}>
        Ingen matlåda
      </option>
      {plan.items.map(({ recipeId }) => {
        const recipe = find(recipeId);
        const left = remaining(plan, recipeId);
        const mine = recipeId === current;
        return (
          <option key={recipeId} value={recipeId} disabled={!mine && left <= 0}>
            <PickerChoice
              emoji={recipe ? recipeEmoji(recipe) : "🍱"}
              title={recipe?.title ?? "Borttaget recept"}
              note={mine ? null : left > 0 ? `${left} kvar` : "Slut"}
            />
          </option>
        );
      })}
    </select>
  );
}

function Basket({
  plan,
  update,
  find,
  inWeek,
  onRemove,
}: {
  plan: Plan;
  update: Update;
  find: Find;
  /** The recipe in this week's list, where it opens to shop for; one that fell out opens to cook from. */
  inWeek: Find;
  /** Out of the basket, with the ticks of the rows only it needed (`removeRecipe`). */
  onRemove: (recipeId: string) => void;
}) {
  return (
    <section className={styles.card} aria-labelledby="basket-title">
      <h2 id="basket-title" className={styles.heading}>
        Varukorgen
      </h2>
      <ul className={styles.items}>
        {plan.items.map(({ recipeId, portions }) => {
          const recipe = find(recipeId);
          const title = recipe?.title ?? "Receptet finns inte längre i veckan";
          return (
            <li key={recipeId} className={styles.item}>
              <span className={styles.thumb} aria-hidden="true">
                {recipe ? recipeEmoji(recipe) : "🍱"}
              </span>
              {recipe ? (
                <Link
                  className={styles.itemTitle}
                  href={inWeek(recipeId) ? recipeHref(recipeId, plan.recipes[recipeId]?.ownItems ? "fynd" : "offers") : cookHref(recipeId)}
                  // Back out to the list (Mina fynd for one chosen there), where the recipe opens in its drawer, or
                  // on to Laga.
                  transitionTypes={[inWeek(recipeId) ? "nav-back" : "nav-forward"]}
                >
                  {title}
                </Link>
              ) : (
                <span className={`${styles.itemTitle} ${styles.muted}`}>
                  {title}
                </span>
              )}
              <div className={styles.itemControls}>
                {recipe && (
                  <PortionStepper
                    value={portions}
                    onChange={(count) =>
                      update((next) => setPortions(next, recipeId, count, recipe))
                    }
                    label={`Antal matlådor av ${title}`}
                  />
                )}
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Ta bort ${title}`}
                  onClick={() => onRemove(recipeId)}
                >
                  Ta bort
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Products that serve several of the week's recipes, and what is left of the packs, each with how many more
 * lunchboxes of a basket recipe it makes and a tap that adds the whole ones: folded away. What is at home
 * isn't bought, so it has no packs to share or leave over.
 */
function Shared({
  groups,
  home,
  uses,
  update,
}: {
  groups: ShoppingGroup[];
  home: readonly string[];
  uses: Map<string, LeftoverUse>;
  update: Update;
}) {
  const rows = groups
    .flatMap((group) => group.rows)
    .filter((row) => !home.includes(row.key));
  const shared = rows.filter((row) => row.usedIn.length > 1);
  const left = rows.filter((row) => row.leftover);
  if (shared.length === 0 && left.length === 0) return null;

  return (
    <details className={`${styles.card} ${styles.disclosure}`}>
      <summary className={styles.heading}>
        Delade varor och rester
        <span className={styles.chevron} aria-hidden="true" />
      </summary>
      <ul className={styles.facts}>
        {shared.map((row) => (
          <li key={`shared-${row.key}`}>
            <span className={styles.strong}>{row.label}</span> räcker till{" "}
            {listText(row.usedIn)}
          </li>
        ))}
        {left.map((row) => {
          const use = uses.get(row.key);
          if (!use) {
            return (
              <li key={`left-${row.key}`}>
                <span className={styles.strong}>{row.leftover}</span>{" "}
                {row.label.toLocaleLowerCase("sv-SE")} blir över
              </li>
            );
          }
          return (
            <li key={`left-${row.key}`} className={styles.leftover}>
              <span>
                <span className={styles.strong}>{use.leftover.text}</span>{" "}
                {use.leftover.name} blir över, räcker till{" "}
                {boxesText(use.covers)} till av {use.title}
              </span>
              {use.add > 0 && (
                <button
                  type="button"
                  className={styles.addMore}
                  // Two leftovers can offer the same lunchboxes: the name says which rest it uses.
                  aria-label={`Lägg till ${boxesText(use.add)} av ${use.title} för resten av ${use.leftover.name}`}
                  onClick={() =>
                    update((next) =>
                      setPortions(
                        next,
                        use.recipeId,
                        portionsOf(next, use.recipeId) + use.add,
                      ),
                    )
                  }
                >
                  Lägg till {use.add}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** "A", "A och B", "A, B och C". */
function listText(items: readonly string[]): string {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} och ${items.at(-1)}`;
}
