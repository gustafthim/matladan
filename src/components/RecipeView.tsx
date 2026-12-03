"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { formatPrice, offerFacts, offerUntil } from "@/lib/offers/format";
import type { Pantry } from "@/lib/offers/ingredients";
import type { OfferRow } from "@/lib/offers/types";
import { portionsOf, setPortions } from "@/lib/plan/plan";
import { useStorePlan } from "@/lib/plan/usePlan";
import type { IngredientLine, LineProduct, Recipe } from "@/lib/recipes/client";
import { kronor } from "@/lib/recipes/price";
import { scaleParts, servingsCount } from "@/lib/recipes/quantity";
import type { SelectedStore } from "@/lib/stores/selection";
import { useWeek } from "@/lib/useWeek";
import { PortionStepper } from "./PortionStepper";
import styles from "./RecipeView.module.css";
import { StoreRequired } from "./StoreRequired";

/** One recipe of the remembered store's week; without a store it sends the visitor to the store picker. */
export function RecipeView() {
  const id = useSearchParams().get("id");
  return (
    <StoreRequired>
      {(store) => <RecipeOfTheWeek store={store} id={id} />}
    </StoreRequired>
  );
}

function RecipeOfTheWeek({
  store,
  id,
}: {
  store: SelectedStore;
  id: string | null;
}) {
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
  return (
    <RecipeDetails
      key={recipe.id}
      store={store}
      recipe={recipe}
      pantry={state.week.pantry}
    />
  );
}

function BackLink() {
  return (
    <Link
      className={styles.back}
      href="/matlador/"
      transitionTypes={["nav-back"]}
    >
      ← Veckans matlådor
    </Link>
  );
}

function RecipeDetails({
  store,
  recipe,
  pantry,
}: {
  store: SelectedStore;
  recipe: Recipe;
  pantry: Pantry;
}) {
  const { plan, update } = useStorePlan(store);
  const servings = servingsCount(recipe.servings) ?? 1;
  const inBasket = portionsOf(plan, recipe.id);
  const [chosen, setChosen] = useState<number | null>(null);
  // The basket's count until the visitor picks another; storage is only read once hydrated.
  const portions = chosen ?? (inBasket || servings);
  const factor = portions / servings;

  return (
    <article className={styles.recipe} aria-labelledby="recipe-title">
      <BackLink />
      <h1 id="recipe-title" className={styles.title}>
        {recipe.title}
      </h1>
      {recipe.source && <p className={styles.muted}>Från {recipe.source}</p>}
      <Facts recipe={recipe} />
      {recipe.description && (
        <p className={styles.description}>{recipe.description}</p>
      )}

      <div className={styles.plan}>
        <PortionStepper
          value={portions}
          onChange={setChosen}
          label="Antal matlådor"
        />
        <AddToBasket
          inBasket={inBasket}
          portions={portions}
          onAdd={() =>
            update((current) => setPortions(current, recipe.id, portions))
          }
        />
      </div>

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="ingredients-title">
          <h2 id="ingredients-title" className={styles.heading}>
            Ingredienser
          </h2>
          {groupBy(
            recipe.ingredients.map((item, index) => ({
              item,
              index,
              group: item.group,
            })),
          ).map(({ group, items }, index) => (
            <div key={index}>
              {group && <h3 className={styles.group}>{group}</h3>}
              <ul className={styles.ingredients}>
                {items.map(({ item: line, index: lineIndex }) => (
                  <Ingredient
                    key={lineIndex}
                    line={line}
                    factor={factor}
                    pantry={pantry}
                    cost={recipe.cost && recipe.cost.lines[lineIndex] * factor}
                  />
                ))}
              </ul>
            </div>
          ))}
          {recipe.cost && (
            <p className={styles.total}>
              {kronor(recipe.cost.perServing)}/matlåda
              <span className={styles.muted}>
                {" "}
                · {kronor(recipe.cost.perServing * portions)} totalt
              </span>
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
        <a
          className={styles.original}
          href={recipe.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Originalreceptet{recipe.source ? ` hos ${recipe.source}` : ""}
          <span className={styles.visuallyHidden}> (öppnas i ny flik)</span>
        </a>
      )}
    </article>
  );
}

/** "Lägg i varukorgen", "Uppdatera varukorgen" when the count changed, and "I varukorgen" when it's there. */
function AddToBasket({
  inBasket,
  portions,
  onAdd,
}: {
  inBasket: number;
  portions: number;
  onAdd: () => void;
}) {
  const done = inBasket === portions;
  const label = done
    ? "I varukorgen"
    : inBasket > 0
      ? "Uppdatera varukorgen"
      : "Lägg i varukorgen";
  return (
    <>
      <button
        type="button"
        className={styles.add}
        onClick={onAdd}
        disabled={done}
      >
        {done && <span aria-hidden="true">✓ </span>}
        {label}
      </button>
      <span className={styles.visuallyHidden} role="status">
        {done
          ? `${portions} ${portions === 1 ? "matlåda" : "matlådor"} i varukorgen`
          : ""}
      </span>
    </>
  );
}

function Facts({ recipe }: { recipe: Recipe }) {
  const facts = [
    recipe.cost && `${kronor(recipe.cost.perServing)}/matlåda`,
    timeText(recipe.minutes),
    recipe.servings,
    recipe.rating && ratingText(recipe.rating),
  ].filter((fact): fact is string => Boolean(fact));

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
  const parts = [
    prep !== null && `${prep} min förberedelse`,
    cook !== null && `${cook} min tillagning`,
  ];
  return parts.filter(Boolean).join(", ") || null;
}

function ratingText({
  value,
  best,
  count,
}: NonNullable<Recipe["rating"]>): string {
  const score = value.toLocaleString("sv-SE", { maximumFractionDigits: 1 });
  return `★ ${score} av ${best ?? 5} (${count} betyg)`;
}

/**
 * One line, made to cook from: the amount for the chosen number of lunchboxes, the food, and a "Rea" tag.
 * A line with a product behind it opens to show which pack to look for, its price and the offer's last day.
 */
function Ingredient({
  line,
  factor,
  pantry,
  cost,
}: {
  line: IngredientLine;
  factor: number;
  pantry: Pantry;
  cost?: number;
}) {
  const offers = uniqueOffers(
    line.onSale.flatMap((name) => pantry.get(name) ?? []),
  );
  const { amount, rest } = scaleParts(line.text, factor);
  const text = `${amount ?? ""}${rest}`.trim();
  const content = (
    <>
      <span className={styles.lineText}>
        {amount && <span className={styles.amount}>{amount}</span>}
        {rest}
        {line.note && <span className={styles.muted}>, {line.note}</span>}
        {line.optional && <span className={styles.muted}> (valfritt)</span>}
      </span>
      {offers.length > 0 && <span className={styles.tag}>Rea</span>}
    </>
  );

  if (offers.length === 0 && !line.product) {
    return (
      <li className={styles.line}>
        <span className={styles.lineRow}>{content}</span>
      </li>
    );
  }
  return (
    <li className={styles.line}>
      <details className={styles.disclosure}>
        <summary className={styles.lineRow}>
          {content}
          <span className={styles.chevron} aria-hidden="true" />
        </summary>
        <div className={styles.lineDetails}>
          {offers.length > 0 ? (
            <ul
              className={styles.offers}
              aria-label={`Erbjudanden för ${text}`}
            >
              {offers.map((offer) => (
                <Offer key={offer.product_id} offer={offer} />
              ))}
            </ul>
          ) : (
            line.product && <Product product={line.product} />
          )}
          {cost !== undefined && (
            <p className={styles.muted}>
              {kronor(cost)} för {text}
            </p>
          )}
        </div>
      </details>
    </li>
  );
}

/** The proof of the discount: the product on offer, as Primat lists it for the store. */
function Offer({ offer }: { offer: OfferRow }) {
  const { price, usualPrice, until } = offerFacts(offer);
  return (
    <li className={styles.offer}>
      <span className={styles.offerName}>
        {offer.name}
        {offer.brand && <span className={styles.muted}> · {offer.brand}</span>}
      </span>
      <span>
        <span className={styles.tag}>På rea</span> {price}
        {usualPrice && <span className={styles.muted}> ord. {usualPrice}</span>}
        {offer.offer_label && (
          <span className={styles.muted}> · {offer.offer_label}</span>
        )}
      </span>
      {until && <span className={styles.muted}>t.o.m. {until}</span>}
    </li>
  );
}

/** A product that isn't on offer: which pack to look for and what it costs. */
function Product({ product }: { product: LineProduct }) {
  return (
    <p className={styles.offer}>
      <span className={styles.offerName}>
        {product.name}
        {product.brand && (
          <span className={styles.muted}> · {product.brand}</span>
        )}
      </span>
      <span>
        {formatPrice(product.offerPrice ?? product.price)}
        {product.offerUntil && (
          <span className={styles.muted}>
            {" "}
            · t.o.m. {offerUntil(product.offerUntil)}
          </span>
        )}
      </span>
    </p>
  );
}

function uniqueOffers(offers: readonly OfferRow[]): OfferRow[] {
  return offers.filter(
    (offer, index) =>
      offers.findIndex((other) => other.product_id === offer.product_id) ===
      index,
  );
}

/** Consecutive items with the same group, in order, so a recipe's sections keep their headings. */
function groupBy<T extends { group: string | null }>(
  items: readonly T[],
): Array<{ group: string | null; items: T[] }> {
  const groups: Array<{ group: string | null; items: T[] }> = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.group === item.group) last.items.push(item);
    else groups.push({ group: item.group, items: [item] });
  }
  return groups;
}
