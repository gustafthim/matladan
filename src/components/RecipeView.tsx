"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { formatPrice, offerFacts, offerUntil } from "@/lib/offers/format";
import type { Pantry } from "@/lib/offers/ingredients";
import { offerLink } from "@/lib/offers/link";
import { nearbySavings, type NearbyLine, type NearbySavings } from "@/lib/offers/nearby";
import type { OfferRow } from "@/lib/offers/types";
import { boxesText, portionHint, type PortionHint } from "@/lib/plan/leftovers";
import { portionsOf, setPortions } from "@/lib/plan/plan";
import { useStorePlan } from "@/lib/plan/usePlan";
import type { IngredientLine, LineProduct, Recipe } from "@/lib/recipes/client";
import { kronor } from "@/lib/recipes/price";
import { scaleLine, scaleParts, servingsCount } from "@/lib/recipes/quantity";
import { distanceText, nameWithoutCity } from "@/lib/stores/nearby";
import type { SelectedStore } from "@/lib/stores/selection";
import { tourEvent } from "@/lib/tour/useTour";
import { useNearby } from "@/lib/useNearby";
import { ExternalLink } from "./ExternalLink";
import { PortionStepper } from "./PortionStepper";
import styles from "./RecipeView.module.css";

interface RecipeDetailsProps {
  store: SelectedStore;
  recipe: Recipe;
  /** The week's recipes, so the basket's leftovers count every recipe in it. */
  recipes: readonly Recipe[];
  pantry: Pantry;
  /** The title's id, for the dialog or region the recipe is shown in to be named by it. */
  titleId: string;
}

/**
 * One recipe of the store's week, to shop for: facts, the portion stepper and "Lägg i varukorgen" (and
 * "Visa veckan" once it is in the basket), the ingredients with the offer behind each discounted one, the
 * steps and a link to the original. The recipe drawer shows it (RecipeDrawer); give it a `key` per recipe,
 * so the chosen count starts over. CookingRecipe is the same recipe made to cook from.
 */
export function RecipeDetails({ store, recipe, recipes, pantry, titleId }: RecipeDetailsProps) {
  const { plan, update } = useStorePlan(store);
  const servings = servingsCount(recipe.servings) ?? 1;
  const inBasket = portionsOf(plan, recipe.id);
  const [chosen, setChosen] = useState<number | null>(null);
  // The basket's count until the visitor picks another; storage is only read once hydrated.
  const portions = chosen ?? (inBasket || servings);
  const factor = portions / servings;
  const hint = useMemo(
    () => portionHint(plan, recipes, pantry, recipe, portions),
    [plan, recipes, pantry, recipe, portions],
  );
  const neighbours = useNearby(store);
  const nearby = useMemo(() => nearbySavings(recipe, neighbours, portions), [recipe, neighbours, portions]);

  return (
    <article className={styles.recipe}>
      <RecipeHead
        recipe={recipe}
        titleId={titleId}
        facts={[
          recipe.cost && `${kronor(recipe.cost.perServing)}/matlåda`,
          timeText(recipe.minutes),
          recipe.servings,
          recipe.rating && ratingText(recipe.rating),
        ]}
      >
        {nearby?.summarize && <NearbySummary nearby={nearby} />}
      </RecipeHead>

      <div className={styles.plan}>
        <PortionStepper
          value={portions}
          onChange={setChosen}
          label="Antal matlådor"
          tour="portions"
        />
        <AddToBasket
          inBasket={inBasket}
          portions={portions}
          onAdd={() => {
            update((current) => setPortions(current, recipe.id, portions, recipe));
            tourEvent("added");
          }}
        />
        {inBasket > 0 && (
          <Link
            className={styles.week}
            href="/matlador/vecka/"
            // In place of the drawer's step: Back from the week goes to the list, not into the drawer again.
            replace
            transitionTypes={["nav-forward"]}
            data-primary={inBasket === portions || undefined}
            data-tour="week-link"
          >
            Visa veckan
          </Link>
        )}
      </div>
      {hint && <LeftoverHint hint={hint} onChoose={setChosen} />}

      <div className={styles.columns}>
        <Ingredients recipe={recipe} factor={factor} pantry={pantry} nearby={nearby} titleId={titleId}>
          {recipe.cost && (
            <p className={styles.total}>
              {kronor(recipe.cost.perServing)}/matlåda
              <span className={styles.muted}>
                {" "}
                · {kronor(recipe.cost.perServing * portions)} totalt
              </span>
            </p>
          )}
        </Ingredients>
        <section className={styles.card} aria-labelledby={`${titleId}-steps`}>
          <h3 id={`${titleId}-steps`} className={styles.heading}>
            Gör så här
          </h3>
          {groupBy(recipe.steps).map(({ group, items }, index) => (
            <div key={index}>
              {group && <h4 className={styles.group}>{group}</h4>}
              <ol className={styles.steps}>
                {items.map((step, stepIndex) => (
                  <li key={stepIndex}>{step.text}</li>
                ))}
              </ol>
            </div>
          ))}
          <Notes notes={recipe.notes} />
        </section>
      </div>

      <Original recipe={recipe} />
    </article>
  );
}

interface CookingRecipeProps {
  recipe: Recipe;
  /** The lunchboxes the basket cooks: every amount is scaled to them. */
  portions: number;
  titleId: string;
}

/**
 * A basket recipe made to cook from, in the Laga view: the amounts for the basket's lunchboxes, and the steps
 * in large type, each ticked off with a tap. Nothing to buy, so no stepper, no basket and no offers. Give it
 * a `key` per recipe, so the ticks start over.
 */
export function CookingRecipe({ recipe, portions, titleId }: CookingRecipeProps) {
  const factor = portions / (servingsCount(recipe.servings) ?? 1);
  return (
    <article className={styles.recipe}>
      <RecipeHead
        recipe={recipe}
        titleId={titleId}
        facts={[`${portions} ${portions === 1 ? "matlåda" : "matlådor"}`, timeText(recipe.minutes)]}
      />
      <div className={styles.columns}>
        <Ingredients recipe={recipe} factor={factor} pantry={null} titleId={titleId} />
        <CookingSteps recipe={recipe} titleId={titleId} />
      </div>
      <Original recipe={recipe} />
    </article>
  );
}

/** The title, where it is from, the facts, what `children` adds by the price, and the description. */
function RecipeHead({
  recipe,
  titleId,
  facts,
  children,
}: {
  recipe: Recipe;
  titleId: string;
  facts: ReadonlyArray<string | null | undefined | 0 | false>;
  children?: ReactNode;
}) {
  return (
    <>
      <h2 id={titleId} className={styles.title} tabIndex={-1}>
        {recipe.title}
      </h2>
      {recipe.source && <p className={styles.muted}>Från {recipe.source}</p>}
      <Facts facts={facts} />
      {children}
      {recipe.description && (
        <p className={styles.description}>{recipe.description}</p>
      )}
    </>
  );
}

/**
 * The ingredient list, scaled by `factor`. With the week's pantry each line can open to the offer or product
 * behind it, and says where near it costs less; without (cooking) the lines are plain.
 */
function Ingredients({
  recipe,
  factor,
  pantry,
  nearby = null,
  titleId,
  children,
}: {
  recipe: Recipe;
  factor: number;
  pantry: Pantry | null;
  nearby?: NearbySavings | null;
  titleId: string;
  children?: ReactNode;
}) {
  return (
    <section className={styles.card} aria-labelledby={`${titleId}-ingredients`}>
      <h3 id={`${titleId}-ingredients`} className={styles.heading}>
        Ingredienser
      </h3>
      {groupBy(
        recipe.ingredients.map((item, index) => ({
          item,
          index,
          group: item.group,
        })),
      ).map(({ group, items }, index) => (
        <div key={index}>
          {group && <h4 className={styles.group}>{group}</h4>}
          <ul className={styles.ingredients}>
            {items.map(({ item: line, index: lineIndex }) =>
              pantry ? (
                <Ingredient
                  key={lineIndex}
                  line={line}
                  factor={factor}
                  pantry={pantry}
                  cost={recipe.cost && recipe.cost.lines[lineIndex] * factor}
                  near={nearby?.lines[lineIndex] ?? null}
                />
              ) : (
                <li key={lineIndex} className={styles.line}>
                  <span className={styles.lineRow}>
                    <LineText line={line} factor={factor} />
                  </span>
                </li>
              ),
            )}
          </ul>
        </div>
      ))}
      {children}
    </section>
  );
}

/**
 * The steps to cook from: numbered across the recipe's sections, in large type, each a checkbox that a tap
 * anywhere on it ticks off. The ticks last while the recipe is open; nothing is saved.
 */
function CookingSteps({ recipe, titleId }: { recipe: Recipe; titleId: string }) {
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const toggle = (index: number) => {
    const next = new Set(done);
    if (!next.delete(index)) next.add(index);
    setDone(next);
  };
  const numbered = recipe.steps.map((step, index) => ({ ...step, index }));

  return (
    <section className={styles.card} aria-labelledby={`${titleId}-steps`}>
      <h3 id={`${titleId}-steps`} className={styles.heading}>
        Gör så här
      </h3>
      {groupBy(numbered).map(({ group, items }, groupIndex) => (
        <div key={groupIndex}>
          {group && <h4 className={styles.group}>{group}</h4>}
          <ol className={styles.cookSteps}>
            {items.map((step) => (
              <li key={step.index}>
                <label className={styles.cookStep} data-done={done.has(step.index) || undefined}>
                  <input
                    type="checkbox"
                    className={styles.cookCheck}
                    checked={done.has(step.index)}
                    onChange={() => toggle(step.index)}
                  />
                  <span className={styles.cookNumber} aria-hidden="true">
                    {done.has(step.index) ? "✓" : step.index + 1}
                  </span>
                  <span className={styles.cookText}>
                    <span className={styles.visuallyHidden}>Steg {step.index + 1}: </span>
                    {step.text}
                  </span>
                </label>
              </li>
            ))}
          </ol>
        </div>
      ))}
      <Notes notes={recipe.notes} />
    </section>
  );
}

function Notes({ notes }: { notes: readonly string[] }) {
  if (notes.length === 0) return null;
  return (
    <>
      <h4 className={styles.group}>Tips</h4>
      <ul className={styles.notes}>
        {notes.map((note, index) => (
          <li key={index}>{note}</li>
        ))}
      </ul>
    </>
  );
}

function Original({ recipe }: { recipe: Recipe }) {
  if (!recipe.url) return null;
  return (
    <ExternalLink className={styles.original} href={recipe.url}>
      Originalreceptet{recipe.source ? ` hos ${recipe.source}` : ""}
    </ExternalLink>
  );
}

/**
 * What the chosen count leaves over of the pack worth the most, how many more lunchboxes it makes, and, when
 * a few more use the pack up without another pack of anything, a tap that sets the stepper to that count.
 */
function LeftoverHint({ hint, onChoose }: { hint: PortionHint; onChoose: (count: number) => void }) {
  const { leftover, covers, suggestion } = hint;
  return (
    <p className={styles.hint}>
      <span>
        {leftover.text} {leftover.name} blir över
        {covers >= 0.5 && `, räcker till ${boxesText(covers)} till`}
      </span>
      {suggestion !== null && (
        <button type="button" className={styles.hintAction} onClick={() => onChoose(suggestion)}>
          Ändra till {suggestion} matlådor
        </button>
      )}
    </p>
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
        data-tour="add"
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

/** The recipe's facts as chips; the empty ones are left out. */
function Facts({ facts: candidates }: { facts: ReadonlyArray<string | null | undefined | 0 | false> }) {
  const facts = candidates.filter((fact): fact is string => Boolean(fact));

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
 * One line, made to cook from: the amount for the chosen number of lunchboxes, the food, and a "Rea" tag,
 * with a quiet line under it when a store near sells it for less. A line with a product behind it opens to
 * show which pack to look for, its price and the offer's last day.
 */
function Ingredient({
  line,
  factor,
  pantry,
  cost,
  near,
}: {
  line: IngredientLine;
  factor: number;
  pantry: Pantry;
  cost?: number;
  near: NearbyLine | null;
}) {
  const offers = uniqueOffers(
    line.onSale.flatMap((name) => pantry.get(name) ?? []),
  );
  const text = scaleLine(line.text, factor).trim();
  const content = (
    <>
      {near ? (
        <span className={styles.lineStack}>
          <LineText line={line} factor={factor} />
          <NearbyNote near={near} />
        </span>
      ) : (
        <LineText line={line} factor={factor} />
      )}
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

/** By the price: what a lunchbox costs with the stores near, "≈ 23 kr/matlåda med 2 butiker nära". */
function NearbySummary({ nearby }: { nearby: NearbySavings }) {
  const count = nearby.stores.length;
  return (
    <p className={styles.nearbySummary}>
      <PinIcon />
      <span>
        {kronor(nearby.perServing.nearby)}/matlåda med {count} {count === 1 ? "butik" : "butiker"} nära
      </span>
    </p>
  );
}

/**
 * Under an ingredient: "8 kr billigare hos Prisbilla Mariatorget · 0,6 km", after a "Rea" tag when it is the
 * offer there that makes it cheaper, and without one when it is the shelf price.
 */
function NearbyNote({ near }: { near: NearbyLine }) {
  return (
    <span className={styles.nearby}>
      <PinIcon />
      <span>
        {near.onOffer && <span className={styles.nearbyTag}>Rea</span>}
        <span className={styles.nearbySaving}>{Math.round(near.saving)} kr billigare</span> hos{" "}
        {nameWithoutCity(near.store)} · {distanceText(near.distanceKm)}
      </span>
    </span>
  );
}

/** A map pin: a store near the chosen one. */
function PinIcon() {
  return (
    <svg className={styles.pin} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 21s-6.5-6.1-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.9 12 21 12 21Z" />
      <circle cx="12" cy="9.8" r="2.4" />
    </svg>
  );
}

/** The proof of the discount: the product on offer, as Primat lists it for the store, and where to see it. */
function Offer({ offer }: { offer: OfferRow }) {
  const { price, usualPrice, label, until } = offerFacts(offer);
  const link = offerLink(offer);
  return (
    <li className={styles.offer}>
      <span className={styles.offerName}>
        {offer.name}
        {offer.brand && <span className={styles.muted}> · {offer.brand}</span>}
      </span>
      <span>
        <span className={styles.tag}>På rea</span> {price}
        {usualPrice && <span className={styles.muted}> ord. {usualPrice}</span>}
        {label && <span className={styles.muted}> · {label}</span>}
      </span>
      {until && <span className={styles.muted}>t.o.m. {until}</span>}
      {link && (
        <ExternalLink className={styles.source} href={link.href}>
          Visa <span className={styles.visuallyHidden}>{offer.name} </span>hos {link.chain}
        </ExternalLink>
      )}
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

/** The line's amount for the lunchboxes chosen, set apart, then the food and its note. */
function LineText({ line, factor }: { line: IngredientLine; factor: number }) {
  const { amount, rest } = scaleParts(line.text, factor);
  return (
    <span className={styles.lineText}>
      {amount && <span className={styles.amount}>{amount}</span>}
      {rest}
      {line.note && <span className={styles.muted}>, {line.note}</span>}
      {line.optional && <span className={styles.muted}> (valfritt)</span>}
    </span>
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
