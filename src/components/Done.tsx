"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Pantry } from "@/lib/offers/ingredients";
import type { Neighbour } from "@/lib/offers/nearby";
import { recipeCosts } from "@/lib/plan/cost";
import { markRated, totalPortions, type Plan } from "@/lib/plan/plan";
import { shoppingList, weekTotals } from "@/lib/plan/shopping";
import { useDetours } from "@/lib/plan/useDetours";
import { useStorePlan } from "@/lib/plan/usePlan";
import { tourEvent } from "@/lib/tour/useTour";
import type { Recipe } from "@/lib/recipes/client";
import { recipeEmoji } from "@/lib/recipes/emoji";
import { wholeKronor } from "@/lib/recipes/price";
import type { SelectedStore } from "@/lib/stores/selection";
import { useBasketWeek } from "@/lib/useWeek";
import { viewPart } from "@/lib/viewMoves";
import styles from "./Done.module.css";
import { ErrorNotice } from "./ErrorNotice";
import { asksFeedback, Feedback } from "./Feedback";
import { StoreRequired } from "./StoreRequired";

/** What the week's shopping cost, all in all and per lunchbox: an estimate from the list, not a receipt. */
export function DoneView() {
  return <StoreRequired>{(store) => <Done store={store} />}</StoreRequired>;
}

function Done({ store }: { store: SelectedStore }) {
  const { plan, update } = useStorePlan(store);
  const { state, retry } = useBasketWeek(store, plan);
  const { extra } = useDetours(store);
  const heading = useRef<HTMLHeadingElement>(null);
  // The price waits for the visitor's answer to "Hur gick handlingen?", or for "Hoppa över".
  const [answered, setAnswered] = useState(false);
  const waiting = asksFeedback(plan.rated) && !answered;

  return (
    <section className={styles.view} aria-labelledby="done-title">
      <h1 ref={heading} id="done-title" tabIndex={-1} className={styles.title} {...viewPart("klart-heading")}>
        Vad det kostade
      </h1>
      {state.status === "loading" && (
        <p className={styles.status} role="status">
          Hämtar veckan…
        </p>
      )}
      {state.status === "error" && (
        <ErrorNotice surface="done" failure={state.failure} onRetry={retry} />
      )}
      {state.status === "ready" &&
        (plan.items.length === 0 ? (
          <p className={styles.status}>Varukorgen är tom.</p>
        ) : (
          <>
            <Feedback
              chain={store.chain}
              rated={plan.rated}
              onAnswer={() => {
                setAnswered(true);
                tourEvent("rated");
              }}
              onRated={() => update(markRated)}
              onSkip={() => {
                update(markRated);
                tourEvent("rated");
                // The bubble and its button go: on to the heading, and the figures under it.
                heading.current?.focus();
              }}
            />
            <Costs
              plan={plan}
              recipes={state.week.recipes}
              pantry={state.week.pantry}
              extra={extra}
              waiting={waiting}
            />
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
 * and marked "≈". While `waiting`, a shimmer in their place says the price is being worked out (board B3).
 */
function Costs({
  plan,
  recipes,
  pantry,
  extra,
  waiting,
}: {
  plan: Plan;
  recipes: readonly Recipe[];
  pantry: Pantry;
  extra: readonly Neighbour[];
  waiting: boolean;
}) {
  const groups = shoppingList(plan, recipes, pantry, extra);
  const totals = weekTotals(groups, plan.home);
  const portions = totalPortions(plan);
  const about = totals.exact ? "" : "≈ ";
  const atHome = groups
    .flatMap((group) => group.rows)
    .filter((row) => plan.home.includes(row.key)).length;
  const figures = [
    { label: totals.exact ? "Totalt" : "Reavarorna", kronor: totals.cost },
    ...(totals.saved >= 1 ? [{ label: "Du sparade", kronor: totals.saved }] : []),
    { label: totals.exact ? "Per matlåda" : "Per matlåda för reavarorna", kronor: totals.cost / portions },
  ];

  if (waiting) return <Reckoning labels={totals.cost > 0 ? figures.map((figure) => figure.label) : []} />;
  return (
    <>
      {totals.cost > 0 && (
        <dl className={styles.summary} aria-label="Vad veckan kostade" {...viewPart("klart-costs")}>
          {figures.map(({ label, kronor }) => (
            <div key={label} className={styles.figure}>
              <dt className={styles.label}>{label}</dt>
              <dd className={styles.big}>
                {about}
                {wholeKronor(kronor)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <section className={styles.card} aria-labelledby="boxes-title" data-tour="boxes">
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

/**
 * "Vi beräknar priset…" and a shimmer where the figures and the lunchboxes will be, under their own labels: the
 * price shows once "Hur gick handlingen?" is answered or skipped. Still under reduced motion.
 */
function Reckoning({ labels }: { labels: readonly string[] }) {
  return (
    <div className={styles.reckoning} {...viewPart("klart-costs")}>
      <p role="status" className={styles.reckoningText}>
        Vi beräknar priset…
      </p>
      <div className={styles.summary} aria-hidden="true">
        {labels.map((label) => (
          <div key={label} className={styles.figure}>
            <span className={styles.label}>{label}</span>
            <span className={`${styles.shim} ${styles.shimFigure}`} />
          </div>
        ))}
      </div>
      <div className={styles.shimRows} aria-hidden="true">
        <span className={`${styles.shim} ${styles.shimRow}`} />
        <span className={`${styles.shim} ${styles.shimRow}`} />
      </div>
    </div>
  );
}
