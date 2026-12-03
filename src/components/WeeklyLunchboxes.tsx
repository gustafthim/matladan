"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Recipe } from "@/lib/recipes/client";
import { availableFilters, filterRecipes, type Filter } from "@/lib/recipes/filter";
import { kronor } from "@/lib/recipes/price";
import { availableSorts, DEFAULT_SORT, sortRecipes, type Sort, type SortId } from "@/lib/recipes/sort";
import type { SelectedStore } from "@/lib/stores/selection";
import { storeKey } from "@/lib/stores/types";
import { recipeHref } from "@/lib/recipes/href";
import { useWeek, type WeekState } from "@/lib/useWeek";
import { FilterMenu } from "./FilterMenu";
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

/** Search, a filter menu and a sort order over the week's recipes, shown PAGE_SIZE at a time. */
function RecipeBrowser({ recipes }: { recipes: Recipe[] }) {
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [sort, setSort] = useState<SortId>(DEFAULT_SORT.id);
  const [shown, setShown] = useState(PAGE_SIZE);

  const filters = useMemo(() => availableFilters(recipes), [recipes]);
  const sorts = useMemo(() => availableSorts(recipes), [recipes]);
  const active = useMemo(() => filters.filter((filter) => chosen.has(filter.id)), [filters, chosen]);
  const visible = useMemo(() => sortRecipes(filterRecipes(recipes, search, active), sort), [recipes, search, active, sort]);

  const choose = (next: ReadonlySet<string>) => {
    setChosen(next);
    setShown(PAGE_SIZE);
  };
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    choose(next);
  };

  return (
    <>
      <div className={styles.tools}>
        <input
          type="search"
          className={styles.search}
          aria-label="Sök bland matlådorna"
          placeholder="Sök recept eller ingrediens"
          enterKeyHint="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setShown(PAGE_SIZE);
          }}
        />
        {(filters.length > 0 || sorts.length > 1) && (
          <div className={styles.controls}>
            {filters.length > 0 && (
              <FilterMenu
                filters={filters}
                chosen={chosen}
                matching={visible.length}
                onToggle={toggle}
                onClear={() => choose(new Set())}
              />
            )}
            {sorts.length > 1 && (
              <SortSelect
                sorts={sorts}
                value={sort}
                onChange={(next) => {
                  setSort(next);
                  setShown(PAGE_SIZE);
                }}
              />
            )}
          </div>
        )}
        {active.length > 0 && <ActiveFilters filters={active} onRemove={toggle} />}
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

/** A native select, so a phone shows its own picker. */
function SortSelect({ sorts, value, onChange }: { sorts: Sort[]; value: SortId; onChange: (id: SortId) => void }) {
  return (
    <span className={styles.sort}>
      <select
        className={styles.select}
        aria-label="Sortera"
        value={value}
        onChange={(event) => onChange(event.target.value as SortId)}
      >
        {sorts.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}

/** The chosen filters, each removed with a tap. */
function ActiveFilters({ filters, onRemove }: { filters: Filter[]; onRemove: (id: string) => void }) {
  return (
    <ul className={styles.active} aria-label="Valda filter">
      {filters.map((filter) => (
        <li key={filter.id}>
          <button
            type="button"
            className={styles.activeChip}
            aria-label={`Ta bort filter ${filter.label}`}
            onClick={() => onRemove(filter.id)}
          >
            {filter.label}
            <span aria-hidden="true">✕</span>
          </button>
        </li>
      ))}
    </ul>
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
