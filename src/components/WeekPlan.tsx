"use client";

import Link from "next/link";
import { EMPTY_PLAN, setPortions, totalPortions, type Plan } from "@/lib/plan/plan";
import { removeRecipe } from "@/lib/plan/removal";
import {
  shoppingList,
  weekTotals,
  type ShoppingGroup,
  type WeekTotals,
} from "@/lib/plan/shopping";
import { useDetours } from "@/lib/plan/useDetours";
import { useStorePlan } from "@/lib/plan/usePlan";
import type { Pantry } from "@/lib/offers/ingredients";
import type { Recipe } from "@/lib/recipes/client";
import { recipeEmoji } from "@/lib/recipes/emoji";
import { cookHref, recipeHref } from "@/lib/recipes/href";
import type { SelectedStore } from "@/lib/stores/selection";
import { useBasketWeek } from "@/lib/useWeek";
import { wholeKronor } from "@/lib/recipes/price";
import { viewPart } from "@/lib/viewMoves";
import { ErrorNotice } from "./ErrorNotice";
import { PortionStepper } from "./PortionStepper";
import { StoreRequired } from "./StoreRequired";
import { WeekPlanner } from "./WeekPlanner";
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
      <h1 id="week-title" className={styles.title} {...viewPart("vecka-heading")}>
        Planera veckan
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
      <WeekPlanner plan={plan} update={update} find={find} />
      <Basket
        plan={plan}
        update={update}
        find={find}
        inWeek={inWeek}
        onRemove={(id) => update((next) => removeRecipe(next, id, recipes, pantry))}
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

/**
 * What the week costs and saves, on one line so the days start high on a phone: "693 kr · sparar 198 kr ·
 * 43 kr/matlåda" in demo mode, where it is exact; "Reavarorna ≈ 104 kr · sparar ≈ 40 kr" with real data, where
 * only the offers have a price. A screen reader hears each figure with its whole name ("Veckan kostar 693 kr").
 */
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
    <dl className={styles.summary} aria-label="Veckans kostnad" {...viewPart("vecka-costs")}>
      <div className={styles.figure}>
        {totals.exact ? (
          <dt className={styles.visuallyHidden}>Veckan kostar</dt>
        ) : (
          <dt>
            Reavarorna<span className={styles.visuallyHidden}> kostar</span>
          </dt>
        )}
        <dd className={styles.amount}>
          {about}
          {wholeKronor(totals.cost)}
        </dd>
      </div>
      {totals.saved >= 1 && (
        <div className={styles.figure}>
          <dt>
            <span className={styles.visuallyHidden}>Du </span>sparar
          </dt>
          <dd className={styles.amount}>
            {about}
            {wholeKronor(totals.saved)}
          </dd>
        </div>
      )}
      {totals.exact && (
        <div className={styles.figure}>
          <dt className={styles.visuallyHidden}>Per matlåda</dt>
          <dd className={styles.amount}>
            {wholeKronor(totals.cost / portions)}
            <span aria-hidden="true">/matlåda</span>
          </dd>
        </div>
      )}
    </dl>
  );
}

type Find = (id: string) => Recipe | undefined;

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
