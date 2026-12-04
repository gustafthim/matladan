"use client";

import Link from "next/link";
import type { Pantry } from "@/lib/offers/ingredients";
import type { Neighbour } from "@/lib/offers/nearby";
import { recipeCosts } from "@/lib/plan/cost";
import { totalPortions, type Plan } from "@/lib/plan/plan";
import { shoppingList, weekTotals } from "@/lib/plan/shopping";
import { useDetours } from "@/lib/plan/useDetours";
import { useStorePlan } from "@/lib/plan/usePlan";
import type { Recipe } from "@/lib/recipes/client";
import { recipeEmoji } from "@/lib/recipes/emoji";
import { wholeKronor } from "@/lib/recipes/price";
import type { SelectedStore } from "@/lib/stores/selection";
import { useWeek } from "@/lib/useWeek";
import styles from "./Done.module.css";
import { Feedback } from "./Feedback";
import { StoreRequired } from "./StoreRequired";

/** What the week's shopping cost, all in all and per lunchbox: an estimate from the list, not a receipt. */
export function DoneView() {
  return <StoreRequired>{(store) => <Done store={store} />}</StoreRequired>;
}

function Done({ store }: { store: SelectedStore }) {
  const { state, retry } = useWeek(store);
  const { plan } = useStorePlan(store);
  const { extra } = useDetours(store);

  return (
    <section className={styles.view} aria-labelledby="done-title">
      <h1 id="done-title" className={styles.title}>
        Vad det kostade
      </h1>
      {state.status === "loading" && (
        <p className={styles.status} role="status">
          Hämtar veckan…
        </p>
      )}
      {state.status === "error" && (
        <div role="alert" className={styles.status}>
          <p>Kunde inte hämta veckan. {state.message}</p>
          <button type="button" className={styles.secondary} onClick={retry}>
            Försök igen
          </button>
        </div>
      )}
      {state.status === "ready" &&
        (plan.items.length === 0 ? (
          <p className={styles.status}>Varukorgen är tom.</p>
        ) : (
          <>
            <Costs
              plan={plan}
              recipes={state.week.recipes}
              pantry={state.week.pantry}
              extra={extra}
            />
            <Feedback chain={store.chain} />
          </>
        ))}
      <div className={styles.actions}>
        <Link className={styles.primary} href="/matlador/laga/" transitionTypes={["nav-forward"]} data-tour="cook-link">
          Laga mat
        </Link>
        <Link className={styles.secondary} href="/matlador/vecka/" transitionTypes={["nav-back"]}>
          Till veckan
        </Link>
      </div>
    </section>
  );
}

/**
 * The week's cost without what was at home, what the offers (and the extra stores near) saved, and what a
 * lunchbox cost. Exact in demo mode; with real data only the offers have a price, so the figures are theirs
 * and marked "≈".
 */
function Costs({
  plan,
  recipes,
  pantry,
  extra,
}: {
  plan: Plan;
  recipes: readonly Recipe[];
  pantry: Pantry;
  extra: readonly Neighbour[];
}) {
  const groups = shoppingList(plan, recipes, pantry, extra);
  const totals = weekTotals(groups, plan.home);
  const portions = totalPortions(plan);
  const about = totals.exact ? "" : "≈ ";
  const atHome = groups
    .flatMap((group) => group.rows)
    .filter((row) => plan.home.includes(row.key)).length;

  return (
    <>
      {totals.cost > 0 && (
        <dl className={styles.summary} aria-label="Vad veckan kostade">
          <div className={styles.figure}>
            <dt>{totals.exact ? "Totalt" : "Reavarorna"}</dt>
            <dd className={styles.big}>
              {about}
              {wholeKronor(totals.cost)}
            </dd>
          </div>
          {totals.saved >= 1 && (
            <div className={styles.figure}>
              <dt>Du sparade</dt>
              <dd className={styles.big}>
                {about}
                {wholeKronor(totals.saved)}
              </dd>
            </div>
          )}
          <div className={styles.figure}>
            <dt>{totals.exact ? "Per matlåda" : "Per matlåda för reavarorna"}</dt>
            <dd className={styles.big}>
              {about}
              {wholeKronor(totals.cost / portions)}
            </dd>
          </div>
        </dl>
      )}
      <section className={styles.card} aria-labelledby="boxes-title">
        <h2 id="boxes-title" className={styles.heading}>
          Matlådorna
        </h2>
        <ul className={styles.items}>
          {recipeCosts(plan, recipes, pantry, extra).map(
            ({ recipe, portions: count, cost }) => (
              <li key={recipe.id} className={styles.item}>
                <span className={styles.thumb} aria-hidden="true">
                  {recipeEmoji(recipe)}
                </span>
                <span className={styles.itemText}>
                  <span className={styles.itemTitle}>{recipe.title}</span>
                  <span className={styles.muted}>
                    {count} {count === 1 ? "matlåda" : "matlådor"}
                  </span>
                </span>
                <span className={styles.itemCost}>
                  {about}
                  {wholeKronor(cost)}
                </span>
              </li>
            ),
          )}
        </ul>
      </section>
      {atHome > 0 && (
        <p className={styles.home}>
          {atHome} {atHome === 1 ? "vara" : "varor"} hade du hemma
        </p>
      )}
    </>
  );
}
