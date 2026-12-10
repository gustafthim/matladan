"use client";

import { useRef, useState, type KeyboardEvent, type Ref } from "react";
import { DAYS, fillWeek, MEALS, remaining, SLOTS, totalPortions, weekDates, type Plan, type SlotId } from "@/lib/plan/plan";
import { dropped, placedTotal, stackEdges, stillChosen, type DragSource } from "@/lib/plan/placing";
import { useBumpOnChange } from "@/lib/motion/feedback";
import type { Recipe } from "@/lib/recipes/client";
import { recipeKind } from "@/lib/recipes/emoji";
import { cardTone } from "@/lib/recipes/tone";
import { tourEvent } from "@/lib/tour/useTour";
import { viewPart } from "@/lib/viewMoves";
import { DishIcon } from "./DishIcon";
import { useDragToSlot, type Drag } from "./useDragToSlot";
import styles from "./WeekPlanner.module.css";

type Update = (change: (plan: Plan) => Plan) => void;
type Find = (id: string) => Recipe | undefined;
type Handlers = ReturnType<ReturnType<typeof useDragToSlot>["handlers"]>;

const GONE = "Borttaget recept";

/**
 * Planning the week (design lab E5): the days as rows, lunch and dinner side by side, and the basket's lunchboxes
 * in stacks below them, one card edge per lunchbox still to place. A lunchbox goes on a day with a tap on its stack
 * and then on a slot, or by holding it and dragging it there; a filled slot takes the new one, and the old one goes
 * back to its stack. A placed lunchbox comes off with its ✕, or dragged back onto the stacks.
 */
export function WeekPlanner({ plan, update, find }: { plan: Plan; update: Update; find: Find }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const area = useRef<HTMLElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const { drag, handlers, clickWasDrag } = useDragToSlot(area, ghost, (source, target) => {
    update((next) => dropped(next, source, target));
    setChosen(null);
    // The tour's "Dra en matlåda till en dag" waits for a lunchbox from a stack on a day.
    if (target && target !== "stacks" && !source.from) tourEvent("slot-placed");
  });
  const total = totalPortions(plan);
  const out = placedTotal(plan);
  const canFill = out < total && SLOTS.some((slot) => !plan.slots[slot]);
  // The stack chosen a moment ago may have run out since, by "Fyll veckan" or a count lowered.
  const current = stillChosen(plan, chosen);

  function place(slot: SlotId) {
    if (clickWasDrag() || !current) return;
    const next = dropped(plan, { recipeId: current, from: null }, { slot });
    update(() => next);
    setChosen(stillChosen(next, current));
    tourEvent("slot-placed");
  }

  function choose(recipeId: string) {
    if (clickWasDrag()) return;
    setChosen(current === recipeId ? null : recipeId);
  }

  function cancel(event: KeyboardEvent) {
    if (event.key === "Escape" && current) setChosen(null);
  }

  return (
    <section
      ref={area}
      className={styles.planner}
      aria-labelledby="calendar-title"
      data-tour="calendar"
      data-choosing={current ? "" : undefined}
      data-dragging={drag ? "" : undefined}
      onKeyDown={cancel}
    >
      <h2 id="calendar-title" className={styles.visuallyHidden}>
        Kalender
      </h2>
      <div className={styles.head}>
        <p className={styles.count} role="status">
          {out} av {total} utlagda
        </p>
        {canFill && (
          <button
            type="button"
            className={styles.fill}
            data-tour="fill-week"
            onClick={() => {
              setChosen(null);
              update(fillWeek);
            }}
          >
            Fyll veckan
          </button>
        )}
      </div>
      {/* The days and the stacks in one box: the sheet stays at the bottom of the screen within it, so it never
          covers the count and "Fyll veckan" above the days. */}
      <div className={styles.week}>
        <Days plan={plan} find={find} chosen={current} drag={drag} handlers={handlers} onPlace={place} update={update} />
        <Stacks
          plan={plan}
          find={find}
          chosen={current}
          takesBack={drag?.source.from != null}
          aimed={aimedAt(drag, "stacks")}
          showDragTag={out === 0}
          handlers={handlers}
          onChoose={choose}
        />
      </div>
      {drag && <Ghost ref={ghost} recipe={find(drag.source.recipeId)} />}
    </section>
  );
}

interface DaysProps {
  plan: Plan;
  find: Find;
  chosen: string | null;
  drag: Drag | null;
  handlers: (source: DragSource) => Handlers;
  onPlace: (slot: SlotId) => void;
  update: Update;
}

/** The week's days, Monday first, with this week's dates and today marked. */
function Days({ plan, find, chosen, drag, handlers, onPlace, update }: DaysProps) {
  const [today] = useState(() => new Date());
  const dates = weekDates(today);
  return (
    <ol className={styles.days}>
      {DAYS.map((day, index) => (
        <li key={day.id} className={styles.day} data-today={sameDay(dates[index], today) ? "" : undefined}>
          <span className={styles.dayHead}>
            <span className={styles.dayName}>{day.short}</span>
            <span className={styles.date}>{dates[index].getDate()}</span>
          </span>
          {MEALS.map((meal) => {
            const slot: SlotId = `${day.id}-${meal.id}`;
            const recipeId = plan.slots[slot] ?? null;
            return (
              <Slot
                key={meal.id}
                slot={slot}
                label={`${day.label} ${meal.label.toLowerCase()}`}
                meal={meal.label}
                recipeId={recipeId}
                recipe={recipeId ? find(recipeId) : undefined}
                chosen={chosen}
                aimed={aimedAt(drag, slot)}
                handlers={recipeId ? handlers({ recipeId, from: slot }) : undefined}
                onPlace={() => onPlace(slot)}
                onClear={() => update((next) => dropped(next, { recipeId: recipeId!, from: slot }, "stacks"))}
              />
            );
          })}
        </li>
      ))}
    </ol>
  );
}

/** A dragged lunchbox is over the slot, or over the stacks for `"stacks"`. */
function aimedAt(drag: Drag | null, at: SlotId | "stacks"): boolean {
  const target = drag?.target ?? null;
  if (target === null || target === "stacks") return target === at;
  return target.slot === at;
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

interface SlotProps {
  slot: SlotId;
  /** "Måndag lunch". */
  label: string;
  /** "Lunch" or "Middag", in an empty slot. */
  meal: string;
  recipeId: string | null;
  recipe: Recipe | undefined;
  chosen: string | null;
  /** A dragged lunchbox is over it. */
  aimed: boolean;
  handlers: Handlers | undefined;
  onPlace: () => void;
  onClear: () => void;
}

/**
 * A meal of the week: an empty lunchbox with a plus, or the lunchbox on it with its ✕. With a stack chosen, a tap
 * puts one of its lunchboxes here. A screen reader hears "Måndag lunch, tom" or "Måndag lunch, Laxsoppa".
 */
function Slot({ slot, label, meal, recipeId, recipe, chosen, aimed, handlers, onPlace, onClear }: SlotProps) {
  const face = useRef<HTMLButtonElement>(null);
  // A lunchbox set in the slot, or taken off it, settles in with a small lift.
  const shown = useBumpOnChange<HTMLSpanElement>(recipeId, 1.06);
  const title = recipe?.title ?? GONE;
  return (
    <div
      className={styles.slot}
      data-drop={slot}
      data-filled={recipeId ? "" : undefined}
      data-aimed={aimed ? "" : undefined}
    >
      <button
        ref={face}
        type="button"
        className={styles.face}
        aria-label={`${label}, ${recipeId ? title : "tom"}`}
        aria-disabled={chosen ? undefined : true}
        onClick={onPlace}
        {...handlers}
      >
        <span ref={shown} className={styles.faceInner}>
          {recipeId ? (
            <>
              <DishIcon kind={recipe ? recipeKind(recipe) : "ovrigt"} className={styles.slotIcon} />
              <span className={styles.slotTitle}>{title}</span>
            </>
          ) : (
            <>
              <LunchboxPlus />
              <span>{meal}</span>
            </>
          )}
        </span>
      </button>
      {recipeId && (
        <button
          type="button"
          className={styles.clear}
          aria-label={`Ta bort ${title} från ${label.toLowerCase()}`}
          onClick={() => {
            onClear();
            face.current?.focus();
          }}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      )}
    </div>
  );
}

interface StacksProps {
  plan: Plan;
  find: Find;
  chosen: string | null;
  /** A lunchbox is being dragged off a day: the sheet takes it back. */
  takesBack: boolean;
  /** It is over the sheet. */
  aimed: boolean;
  /** "Dra" on the first stack, until a lunchbox is on a day. */
  showDragTag: boolean;
  handlers: (source: DragSource) => Handlers;
  onChoose: (recipeId: string) => void;
}

/**
 * The basket's lunchboxes in stacks, on a sheet that stays at the bottom of the screen while the days scroll
 * past it, and takes a lunchbox dragged back from a day. The line above them says what to do, or which stack is
 * chosen.
 */
function Stacks({ plan, find, chosen, takesBack, aimed, showDragTag, handlers, onChoose }: StacksProps) {
  const chosenTitle = chosen ? (find(chosen)?.title ?? GONE) : null;
  return (
    <div
      className={styles.stacks}
      data-tour="stacks"
      data-drop="stacks"
      data-takes-back={takesBack ? "" : undefined}
      data-aimed={aimed ? "" : undefined}
      {...viewPart("vecka-stacks")}
    >
      <p className={styles.hint} aria-live="polite">
        {chosenTitle ? (
          <>
            <span className={styles.strong}>{chosenTitle} vald</span> · tryck en tom ruta
          </>
        ) : (
          "Ta en matlåda från högen och lägg den på en dag"
        )}
      </p>
      <ul className={styles.stackRow} aria-label="Matlådor att lägga ut">
        {plan.items.map(({ recipeId }, index) => (
          <Stack
            key={recipeId}
            recipe={find(recipeId)}
            left={remaining(plan, recipeId)}
            chosen={chosen === recipeId}
            dragTag={showDragTag && index === 0}
            handlers={handlers({ recipeId, from: null })}
            onChoose={() => onChoose(recipeId)}
          />
        ))}
      </ul>
    </div>
  );
}

interface StackProps {
  recipe: Recipe | undefined;
  left: number;
  chosen: boolean;
  dragTag: boolean;
  handlers: Handlers;
  onChoose: () => void;
}

function Stack({ recipe, left, chosen, dragTag, handlers, onChoose }: StackProps) {
  const kind = recipe ? recipeKind(recipe) : "ovrigt";
  // The edges show how many are left, so the card doesn't say it; a screen reader hears it in the name.
  const leftText = left > 0 ? `${left} kvar` : "Slut";
  return (
    <li className={styles.stackItem}>
      <button
        type="button"
        className={styles.stack}
        data-tone={cardTone(kind)}
        data-edges={stackEdges(left)}
        aria-label={`${recipe?.title ?? GONE} ${leftText}`}
        aria-pressed={chosen}
        disabled={left === 0}
        onClick={onChoose}
        {...(left > 0 ? handlers : {})}
      >
        {dragTag && left > 0 && (
          <span className={styles.dragTag} aria-hidden="true">
            <HandIcon />
            Dra
          </span>
        )}
        <DishIcon kind={kind} className={styles.stackIcon} eager />
        <span className={styles.stackTitle}>{recipe?.title ?? GONE}</span>
        {left === 0 && <span className={styles.left}>Slut</span>}
      </button>
    </li>
  );
}

/** The lifted lunchbox under the finger while it is dragged. */
function Ghost({ ref, recipe }: { ref: Ref<HTMLDivElement>; recipe: Recipe | undefined }) {
  const kind = recipe ? recipeKind(recipe) : "ovrigt";
  return (
    <div ref={ref} className={styles.ghost} data-tone={cardTone(kind)} aria-hidden="true">
      <DishIcon kind={kind} className={styles.stackIcon} eager />
      <span className={styles.stackTitle}>{recipe?.title ?? GONE}</span>
    </div>
  );
}

/** An empty lunchbox with a tomato plus: a meal still to fill (design lab E5). */
function LunchboxPlus() {
  return (
    <svg className={styles.plus} viewBox="0 0 28 24" aria-hidden="true" focusable="false">
      <rect x="2" y="8" width="18" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M2 12h18M7 8V6.5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2V8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="21.5" cy="6.5" r="5.5" fill="var(--tomato)" />
      <path d="M21.5 4v5M19 6.5h5" stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** A hand with its finger down: the "Dra" tag's (design lab E5). */
function HandIcon() {
  return (
    <svg className={styles.hand} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-.6a6 6 0 0 1-4.6-2.2L4.3 14.3a1.5 1.5 0 0 1 2.3-1.9L9 15"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
