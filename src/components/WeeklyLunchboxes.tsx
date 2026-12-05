"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type Ref } from "react";
import type { Recipe } from "@/lib/recipes/client";
import { recipeKind, type RecipeKind } from "@/lib/recipes/emoji";
import {
  availableFilters,
  filterRecipes,
  ITEM_LIMIT_ID,
  itemLimitFilter,
  MAX_ITEMS,
  offersItemLimit,
  type Filter,
} from "@/lib/recipes/filter";
import { kronor } from "@/lib/recipes/price";
import { leftoverMatches, type LeftoverMatch } from "@/lib/plan/leftovers";
import { useStorePlan } from "@/lib/plan/usePlan";
import {
  availableSorts,
  DEFAULT_SORT,
  LEFTOVER_SORT,
  sortByValue,
  sortRecipes,
  type Sort,
  type SortId,
} from "@/lib/recipes/sort";
import type { SelectedStore } from "@/lib/stores/selection";
import { storeKey } from "@/lib/stores/types";
import { recipeHref } from "@/lib/recipes/href";
import { useStuck } from "@/lib/useStuck";
import { useWeek, type WeekState } from "@/lib/useWeek";
import { viewPart } from "@/lib/viewMoves";
import type { Week } from "@/lib/week";
import { DishIcon } from "./DishIcon";
import { ErrorNotice } from "./ErrorNotice";
import { FilterMenu } from "./FilterMenu";
import { PickerChoice, pickerClass } from "./Picker";
import { RecipeDrawer } from "./RecipeDrawer";
import { useDrawerAddress } from "./useDrawerAddress";
import styles from "./WeeklyLunchboxes.module.css";

/** Recipes shown at first, and added by each "Visa fler". */
const PAGE_SIZE = 10;

/** The cards that can be above the fold: two rows of three on a wide screen, three rows of two on a phone. */
const ABOVE_THE_FOLD = 6;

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
    <section className={styles.section} aria-labelledby="lunchboxes-title">
      <h1 id="lunchboxes-title" className={styles.title} {...viewPart("matlador-heading")}>
        Veckans matlådor
      </h1>
      <div className={styles.store} data-testid="chosen-store" {...viewPart("matlador-store")}>
        <span className={styles.storeName}>{store.name}</span>
        <button type="button" className={styles.change} onClick={onChangeStore}>
          Byt butik
        </button>
      </div>
      <WeekBody store={store} state={state} onRetry={retry} />
    </section>
  );
}

function WeekBody({ store, state, onRetry }: { store: SelectedStore; state: WeekState; onRetry: () => void }) {
  if (state.status === "loading") return <WeekSkeleton />;

  if (state.status === "error") {
    return (
      <div className={styles.notice}>
        <ErrorNotice surface="lunchboxes" failure={state.failure} onRetry={onRetry} />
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

  return <RecipeBrowser store={store} week={state.week} />;
}

/** Bones of a skeleton, shaped like the toolbar and the cards, while the week loads. */
const SKELETON_TITLES = ["72%", "58%", "80%", "64%", "52%", "76%"];

/**
 * The list's shape while the week loads: the toolbar and rows like the real cards, with a shimmer that stops
 * under reduced motion. A week this page load already has shows at once, without it.
 */
function WeekSkeleton() {
  return (
    <>
      <p className={styles.visuallyHidden} role="status">
        Laddar veckans matlådor
      </p>
      <div className={styles.skeletonTools} aria-hidden="true">
        <span className={styles.skeletonControl} />
        <span className={styles.skeletonControls}>
          <span className={styles.skeletonControl} />
          <span className={styles.skeletonControl} />
        </span>
      </div>
      <ol className={styles.list} aria-label="Matlådeidéer" aria-busy="true">
        {SKELETON_TITLES.map((width) => (
          <li key={width} className={styles.card} aria-hidden="true" data-skeleton="">
            <span className={`${styles.dish} ${styles.bone}`} />
            <span className={styles.cardBody}>
              <span className={`${styles.bone} ${styles.boneTitle}`} style={{ width }} />
              <span className={`${styles.bone} ${styles.boneFacts}`} />
            </span>
            <span className={`${styles.bone} ${styles.boneAction}`} />
          </li>
        ))}
      </ol>
    </>
  );
}

/** The week's recipes and the drawer that opens one, for the recipe in the address (useDrawerAddress). */
function RecipeBrowser({ store, week }: { store: SelectedStore; week: Week }) {
  const { open, opened, closed: closeAddress } = useDrawerAddress("/matlador/");
  const listRef = useRef<HTMLOListElement>(null);
  const { plan } = useStorePlan(store);
  const matches = useMemo(() => leftoverMatches(plan, week.recipes, week.pantry), [plan, week]);

  const closed = (id: string, byVisitor: boolean) => {
    closeAddress(byVisitor);
    listRef.current?.querySelector<HTMLElement>(`[data-recipe-id="${CSS.escape(id)}"]`)?.focus();
  };

  return (
    <>
      <RecipeList recipes={week.recipes} matches={matches} listRef={listRef} onOpen={opened} />
      <RecipeDrawer store={store} week={week} id={open} onClosed={closed} />
    </>
  );
}

interface RecipeListProps {
  recipes: Recipe[];
  /** The recipes outside the basket that would use its leftovers, by id. */
  matches: Map<string, LeftoverMatch>;
  listRef: Ref<HTMLOListElement>;
  /** A card opened its recipe, in this page. */
  onOpen: () => void;
}

/** Search, a filter menu and a sort order over the week's recipes, shown PAGE_SIZE at a time. */
function RecipeList({ recipes, matches, listRef, onOpen }: RecipeListProps) {
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [itemLimit, setItemLimit] = useState(MAX_ITEMS);
  const [sort, setSort] = useState<SortId>(DEFAULT_SORT.id);
  const [shown, setShown] = useState(PAGE_SIZE);
  const { sentinelRef, stuck } = useStuck<HTMLDivElement>();

  const filters = useMemo(() => availableFilters(recipes), [recipes]);
  const limitable = useMemo(() => offersItemLimit(recipes), [recipes]);
  const sorts = useMemo(
    () => [...availableSorts(recipes), ...(matches.size > 0 ? [LEFTOVER_SORT] : [])],
    [recipes, matches],
  );
  // A sort the list no longer offers (the basket left nothing over) falls back to the default.
  const order = sorts.some((option) => option.id === sort) ? sort : DEFAULT_SORT.id;
  const active = useMemo(() => {
    const chips = filters.filter((filter) => chosen.has(filter.id));
    const limit = limitable ? itemLimitFilter(itemLimit) : null;
    return limit ? [...chips, limit] : chips;
  }, [filters, chosen, limitable, itemLimit]);
  const visible = useMemo(() => {
    const found = filterRecipes(recipes, search, active);
    return order === LEFTOVER_SORT.id
      ? sortByValue(found, (recipe) => matches.get(recipe.id)?.worth ?? null, -1)
      : sortRecipes(found, order);
  }, [recipes, search, active, order, matches]);

  const choose = (next: ReadonlySet<string>) => {
    setChosen(next);
    setShown(PAGE_SIZE);
  };
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    choose(next);
  };
  const limitItems = (max: number) => {
    setItemLimit(max);
    setShown(PAGE_SIZE);
  };
  const remove = (id: string) => (id === ITEM_LIMIT_ID ? limitItems(MAX_ITEMS) : toggle(id));
  const clear = () => {
    choose(new Set());
    setItemLimit(MAX_ITEMS);
  };

  return (
    <>
      <div ref={sentinelRef} className={styles.sentinel} aria-hidden="true" />
      {/* The tour's ring goes under it, as the cards do (data-tour-cover, Tour.tsx). */}
      <div className={styles.tools} data-stuck={stuck || undefined} data-tour-cover="" {...viewPart("matlador-tools")}>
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
        {(filters.length > 0 || limitable || sorts.length > 1) && (
          <div className={styles.controls}>
            {(filters.length > 0 || limitable) && (
              <FilterMenu
                filters={filters}
                chosen={chosen}
                inUse={active.length}
                itemLimit={limitable ? { value: itemLimit, onChange: limitItems } : undefined}
                matching={visible.length}
                onToggle={toggle}
                onClear={clear}
              />
            )}
            {sorts.length > 1 && (
              <SortSelect
                sorts={sorts}
                value={order}
                onChange={(next) => {
                  setSort(next);
                  setShown(PAGE_SIZE);
                }}
              />
            )}
          </div>
        )}
      </div>
      {active.length > 0 && <ActiveFilters filters={active} onRemove={remove} />}
      <p className={styles.visuallyHidden} role="status">
        {visible.length === 1 ? "1 matlåda" : `${visible.length} matlådor`}
      </p>
      {visible.length === 0 ? (
        <p className={styles.status}>Inga matlådor matchar.</p>
      ) : (
        <ol ref={listRef} className={styles.list} aria-label="Matlådeidéer">
          {visible.slice(0, shown).map((recipe, index) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              match={matches.get(recipe.id)}
              onOpen={onOpen}
              tour={index === 0}
              eager={index < ABOVE_THE_FOLD}
            />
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

/** A real select: its list is cream glass where the browser lets us style it (Picker), the phone's own elsewhere. */
function SortSelect({ sorts, value, onChange }: { sorts: Sort[]; value: SortId; onChange: (id: SortId) => void }) {
  return (
    <span className={styles.sort}>
      <select
        className={`${styles.select} ${pickerClass}`}
        aria-label="Sortera"
        value={value}
        onChange={(event) => onChange(event.target.value as SortId)}
      >
        {sorts.map((option) => (
          <option key={option.id} value={option.id}>
            <PickerChoice title={option.label} />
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

/**
 * The card's colours, one tone per family of dishes (WeeklyLunchboxes.module.css, `[data-tone]`): the field at
 * the top fades into a light tone the title sits on.
 */
const TONE_BY_KIND: Record<RecipeKind, "oat" | "peach" | "tomato" | "wood" | "shade"> = {
  fisk: "oat",
  pasta: "oat",
  ris: "oat",
  skaldjur: "peach",
  gryta: "peach",
  streetfood: "peach",
  kyckling: "tomato",
  kott: "wood",
  agg: "shade",
  baljvaxter: "shade",
  sallad: "shade",
  gront: "shade",
  ovrigt: "shade",
};

/**
 * One recipe as a tall card: a clay icon of its kind, the title, the time and the price per lunchbox side by side
 * where there is a price, "N på rea" on top, a mark when it would use the basket's leftovers, and "Välj" at the
 * bottom. "Välj" is the card's one control: its link covers the whole card, so a tap anywhere opens the recipe, and a
 * screen reader hears one link, "Välj Linssoppa". The rest is one tap away, in the drawer, which opens over the list
 * where it stands: no slide, no scroll to the top.
 */
function RecipeCard({
  recipe,
  match,
  onOpen,
  tour,
  eager,
}: {
  recipe: Recipe;
  match?: LeftoverMatch;
  onOpen: () => void;
  /** The card the tour points at: the first. */
  tour: boolean;
  /** Its icon loads at once (DishIcon). */
  eager: boolean;
}) {
  const kind = recipeKind(recipe);
  const onSale = recipe.matchedIngredients.length;

  return (
    <li
      className={styles.card}
      data-tone={TONE_BY_KIND[kind]}
      data-tour={tour ? "recipe" : undefined}
      data-recipe-card={recipe.id}
    >
      <DishIcon kind={kind} className={styles.dish} eager={eager} />
      <div className={styles.cardBody}>
        <p className={styles.cardTitle}>{recipe.title}</p>
        <RecipeFacts recipe={recipe} />
        {match && <p className={styles.rest}>{restText(match)}</p>}
      </div>
      <Link
        className={styles.choose}
        href={recipeHref(recipe.id)}
        scroll={false}
        onNavigate={onOpen}
        data-recipe-id={recipe.id}
      >
        <span className={styles.chooseFace}>Välj</span>
        <span className={styles.visuallyHidden}> {recipe.title}</span>
      </Link>
      {onSale > 0 && <span className={styles.tag}>{onSale} på rea</span>}
    </li>
  );
}

/** "40 min · ≈ 27 kr/matlåda": the time and, where there is one (demo mode), the price per lunchbox, on one row.
 * On a phone's narrow card "/matlåda" is hidden to the eye only: "40 min · ≈ 27 kr". */
function RecipeFacts({ recipe }: { recipe: Recipe }) {
  const minutes = recipe.minutes.total;
  const price = recipe.cost && (
    <>
      {kronor(recipe.cost.perServing)}
      <span className={styles.unit}>/matlåda</span>
    </>
  );
  if (!minutes && !price) return null;

  return (
    <p className={styles.facts}>
      {Boolean(minutes) && <span>{minutes} min</span>}
      {/* The spaces are for the text a screen reader reads: a flex row draws none of them. */}
      {Boolean(minutes) && price && (
        <>
          {" "}
          <span aria-hidden="true">
            ·
          </span>{" "}
        </>
      )}
      {price && <span className={styles.price}>{price}</span>}
    </p>
  );
}

/**
 * "använder din rest av nötfärs"; in demo mode, where every product has a price, what a lunchbox costs with the
 * leftovers taken as bought already instead: "≈ 26 kr/matlåda med din rest", short enough for a phone's line.
 */
function restText({ leftover, perServing }: LeftoverMatch): string {
  return perServing === null ? `använder din rest av ${leftover.name}` : `${kronor(perServing)}/matlåda med din rest`;
}
