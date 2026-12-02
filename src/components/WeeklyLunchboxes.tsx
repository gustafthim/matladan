"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Recipe } from "@/lib/recipes/client";
import { availableFilters, canSortByPrice, cheapestFirst, filterRecipes } from "@/lib/recipes/filter";
import { kronor } from "@/lib/recipes/price";
import type { SelectedStore } from "@/lib/stores/selection";
import { storeKey } from "@/lib/stores/types";
import { recipeHref } from "@/lib/recipes/href";
import { useWeek, type WeekState } from "@/lib/useWeek";
import styles from "./WeeklyLunchboxes.module.css";

/** Recipes shown at first, and added by each "Visa fler". */
const PAGE_SIZE = 10;

interface WeeklyLunchboxesProps {
  store: SelectedStore;
  onChangeStore: () => void;
}

/** Lunchbox recipes from the store's offers; a new store starts over. */
export function WeeklyLunchboxes({ store, onChangeStore }: WeeklyLunchboxesProps) {
  return <LunchboxIdeas key={storeKey(store)} store={store} onChangeStore={onChangeStore} />;
}

function LunchboxIdeas({ store, onChangeStore }: WeeklyLunchboxesProps) {
  const { state, retry } = useWeek(store);

  return (
    <section className={styles.section} aria-labelledby="lunchboxes-title" aria-busy={state.status === "loading"}>
      <h1 id="lunchboxes-title" className={styles.title}>
        Veckans matlådor
      </h1>
      <div className={styles.store} data-testid="chosen-store">
        <span className={styles.storeName}>{store.name}</span>
        <button type="button" className={styles.change} onClick={onChangeStore}>
          Byt butik
        </button>
      </div>
      <WeekBody state={state} onRetry={retry} />
    </section>
  );
}

function WeekBody({ state, onRetry }: { state: WeekState; onRetry: () => void }) {
  if (state.status === "loading") {
    return (
      <p className={styles.status} role="status">
        Letar recept bland veckans erbjudanden…
      </p>
    );
  }

  if (state.status === "error") {
    return (
      <div role="alert" className={styles.error}>
        <p>Kunde inte hämta matlådor. {state.message}</p>
        <button type="button" className={styles.button} onClick={onRetry}>
          Försök igen
        </button>
      </div>
    );
  }

  if (state.week.recipes.length === 0) {
    return (
      <p className={styles.status} role="status">
        Inga lunch- eller middagsrecept matchade veckans erbjudanden.
      </p>
    );
  }

  return <RecipeBrowser recipes={state.week.recipes} />;
}

/** Search and filter chips over the week's recipes, shown PAGE_SIZE at a time. */
function RecipeBrowser({ recipes }: { recipes: Recipe[] }) {
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState(PAGE_SIZE);
  const [cheapFirst, setCheapFirst] = useState(false);

  const filters = useMemo(() => availableFilters(recipes), [recipes]);
  const sortable = useMemo(() => canSortByPrice(recipes), [recipes]);
  const visible = useMemo(() => {
    const matching = filterRecipes(recipes, search, filters.filter((filter) => chosen.has(filter.id)));
    return cheapFirst ? cheapestFirst(matching) : matching;
  }, [recipes, search, filters, chosen, cheapFirst]);

  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
    setShown(PAGE_SIZE);
  };

  return (
    <>
      <div className={styles.tools}>
        <input
          type="search"
          className={styles.search}
          aria-label="Sök bland matlådorna"
          placeholder="Sök recept eller ingrediens"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setShown(PAGE_SIZE);
          }}
        />
        {(filters.length > 0 || sortable) && (
          <div className={styles.filters} role="group" aria-label="Filter">
            {sortable && (
              <button
                type="button"
                className={styles.chip}
                aria-pressed={cheapFirst}
                onClick={() => {
                  setCheapFirst(!cheapFirst);
                  setShown(PAGE_SIZE);
                }}
              >
                Billigast först
              </button>
            )}
            {filters.map((filter) => (
              <button
                key={filter.id}
                type="button"
                className={styles.chip}
                aria-pressed={chosen.has(filter.id)}
                onClick={() => toggle(filter.id)}
              >
                {filter.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className={styles.visuallyHidden} role="status">
        {visible.length === 1 ? "1 matlåda" : `${visible.length} matlådor`}
      </p>
      {visible.length === 0 ? (
        <p className={styles.status}>Inga matlådor matchar.</p>
      ) : (
        <ol className={styles.list} aria-label="Matlådeidéer">
          {visible.slice(0, shown).map((recipe) => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </ol>
      )}
      {visible.length > shown && (
        <button type="button" className={styles.button} onClick={() => setShown(shown + PAGE_SIZE)}>
          Visa fler
        </button>
      )}
    </>
  );
}

function RecipeCard({ recipe }: { recipe: Recipe }) {
  const byline = [
    recipe.cost && `${kronor(recipe.cost.perServing)}/matlåda`,
    recipe.source && `Från ${recipe.source}`,
    recipe.minutes.total && `${recipe.minutes.total} min`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className={styles.card}>
      <Link className={styles.cardTitle} href={recipeHref(recipe.id)} transitionTypes={["nav-forward"]}>
        {recipe.title}
      </Link>
      {byline && <p className={styles.source}>{byline}</p>}
      {recipe.matchedIngredients.length > 0 && (
        <p className={styles.matched}>
          <span className={styles.tag}>På rea</span> {recipe.matchedIngredients.join(", ")}
        </p>
      )}
      {recipe.missingIngredients.length > 0 && (
        <p className={styles.missing}>Behöver även: {recipe.missingIngredients.join(", ")}</p>
      )}
    </li>
  );
}
