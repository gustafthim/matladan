"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { offerFacts } from "@/lib/offers/format";
import type { Pantry } from "@/lib/offers/ingredients";
import type { OfferRow } from "@/lib/offers/types";
import type { IngredientLine, Recipe } from "@/lib/recipes/client";
import { kronor } from "@/lib/recipes/price";
import type { SelectedStore } from "@/lib/stores/selection";
import { readSelectedStore, useSelectedStore } from "@/lib/stores/useSelectedStore";
import { useWeek } from "@/lib/useWeek";
import styles from "./RecipeView.module.css";

/** One recipe of the remembered store's week; without a store it sends the visitor to the store picker. */
export function RecipeView() {
  const id = useSearchParams().get("id");
  const { selected } = useSelectedStore();
  const router = useRouter();

  // Reads storage directly: during hydration the hook still reports the server's "no store".
  useEffect(() => {
    if (!readSelectedStore()) router.replace("/");
  }, [router]);

  if (!selected) return null;
  return <RecipeOfTheWeek store={selected} id={id} />;
}

function RecipeOfTheWeek({ store, id }: { store: SelectedStore; id: string | null }) {
  const { state, retry } = useWeek(store);

  if (state.status === "loading") {
    return (
      <p className={styles.status} role="status">
        Hämtar receptet…
      </p>
    );
  }

  if (state.status === "error") {
    return (
      <div role="alert" className={styles.status}>
        <p>Kunde inte hämta receptet. {state.message}</p>
        <button type="button" className={styles.button} onClick={retry}>
          Försök igen
        </button>
      </div>
    );
  }

  const recipe = state.week.recipes.find((candidate) => candidate.id === id);
  if (!recipe) {
    return (
      <div className={styles.status}>
        <BackLink />
        <p>Receptet finns inte bland veckans matlådor.</p>
      </div>
    );
  }
  return <RecipeDetails recipe={recipe} pantry={state.week.pantry} />;
}

function BackLink() {
  return (
    <Link className={styles.back} href="/matlador/" transitionTypes={["nav-back"]}>
      ← Veckans matlådor
    </Link>
  );
}

function RecipeDetails({ recipe, pantry }: { recipe: Recipe; pantry: Pantry }) {
  return (
    <article className={styles.recipe} aria-labelledby="recipe-title">
      <BackLink />
      <h1 id="recipe-title" className={styles.title}>
        {recipe.title}
      </h1>
      {recipe.source && <p className={styles.muted}>Från {recipe.source}</p>}
      <Facts recipe={recipe} />
      {recipe.description && <p className={styles.description}>{recipe.description}</p>}

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="ingredients-title">
          <h2 id="ingredients-title" className={styles.heading}>
            Ingredienser
          </h2>
          {groupBy(recipe.ingredients.map((item, index) => ({ item, index, group: item.group }))).map(({ group, items }, index) => (
            <div key={index}>
              {group && <h3 className={styles.group}>{group}</h3>}
              <ul className={styles.ingredients}>
                {items.map(({ item: line, index: lineIndex }) => (
                  <Ingredient key={lineIndex} line={line} pantry={pantry} cost={recipe.cost?.lines[lineIndex]} />
                ))}
              </ul>
            </div>
          ))}
          {recipe.cost && (
            <p className={styles.total}>
              {kronor(recipe.cost.perServing)}/matlåda
              <span className={styles.muted}> · {kronor(recipe.cost.perServing * servingsOf(recipe))} totalt</span>
            </p>
          )}
        </section>

        <section className={styles.card} aria-labelledby="steps-title">
          <h2 id="steps-title" className={styles.heading}>
            Gör så här
          </h2>
          {groupBy(recipe.steps).map(({ group, items }, index) => (
            <div key={index}>
              {group && <h3 className={styles.group}>{group}</h3>}
              <ol className={styles.steps}>
                {items.map((step, stepIndex) => (
                  <li key={stepIndex}>{step.text}</li>
                ))}
              </ol>
            </div>
          ))}
          {recipe.notes.length > 0 && (
            <>
              <h3 className={styles.group}>Tips</h3>
              <ul className={styles.notes}>
                {recipe.notes.map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      {recipe.url && (
        <a className={styles.original} href={recipe.url} target="_blank" rel="noopener noreferrer">
          Originalreceptet{recipe.source ? ` hos ${recipe.source}` : ""}
          <span className={styles.visuallyHidden}> (öppnas i ny flik)</span>
        </a>
      )}
    </article>
  );
}

function Facts({ recipe }: { recipe: Recipe }) {
  const facts = [
    recipe.cost && `${kronor(recipe.cost.perServing)}/matlåda`,
    timeText(recipe.minutes),
    recipe.servings,
    recipe.rating && ratingText(recipe.rating),
  ].filter(
    (fact): fact is string => Boolean(fact),
  );

  if (facts.length === 0) return null;
  return (
    <ul className={styles.facts} aria-label="Om receptet">
      {facts.map((fact) => (
        <li key={fact} className={styles.fact}>
          {fact}
        </li>
      ))}
    </ul>
  );
}

function timeText({ prep, cook, total }: Recipe["minutes"]): string | null {
  if (total !== null) return `${total} min`;
  const parts = [prep !== null && `${prep} min förberedelse`, cook !== null && `${cook} min tillagning`];
  return parts.filter(Boolean).join(", ") || null;
}

function ratingText({ value, best, count }: NonNullable<Recipe["rating"]>): string {
  const score = value.toLocaleString("sv-SE", { maximumFractionDigits: 1 });
  return `★ ${score} av ${best ?? 5} (${count} betyg)`;
}

/** Portions as a number, for the total: demo servings read "4 portioner". */
function servingsOf(recipe: Recipe): number {
  return Number.parseInt(recipe.servings ?? "", 10) || 1;
}

function Ingredient({ line, pantry, cost }: { line: IngredientLine; pantry: Pantry; cost?: number }) {
  const offers = uniqueOffers(line.onSale.flatMap((name) => pantry.get(name) ?? []));

  return (
    <li className={offers.length > 0 ? styles.onSale : undefined}>
      <span>
        {line.text}
        {line.note && <span className={styles.muted}>, {line.note}</span>}
        {line.optional && <span className={styles.muted}> (valfritt)</span>}
        {cost !== undefined && <span className={styles.muted}> · {kronor(cost)}</span>}
      </span>
      {offers.length > 0 && (
        <ul className={styles.offers} aria-label={`Erbjudanden för ${line.text}`}>
          {offers.map((offer) => (
            <Offer key={offer.product_id} offer={offer} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** The proof of the discount: the product on offer, as Primat lists it for the store. */
function Offer({ offer }: { offer: OfferRow }) {
  const { price, usualPrice, until } = offerFacts(offer);
  return (
    <li className={styles.offer}>
      <span className={styles.tag}>På rea</span>
      <span className={styles.offerName}>
        {offer.name}
        {offer.brand && <span className={styles.muted}> · {offer.brand}</span>}
      </span>
      <span>
        {price}
        {usualPrice && <span className={styles.muted}> ord. {usualPrice}</span>}
        {offer.offer_label && <span className={styles.muted}> · {offer.offer_label}</span>}
        {until && <span className={styles.muted}> · t.o.m. {until}</span>}
      </span>
    </li>
  );
}

function uniqueOffers(offers: readonly OfferRow[]): OfferRow[] {
  return offers.filter((offer, index) => offers.findIndex((other) => other.product_id === offer.product_id) === index);
}

/** Consecutive items with the same group, in order, so a recipe's sections keep their headings. */
function groupBy<T extends { group: string | null }>(items: readonly T[]): Array<{ group: string | null; items: T[] }> {
  const groups: Array<{ group: string | null; items: T[] }> = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.group === item.group) last.items.push(item);
    else groups.push({ group: item.group, items: [item] });
  }
  return groups;
}
