"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode, type Ref } from "react";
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
import { kronor, wholeKronor } from "@/lib/recipes/price";
import { leftoverMatches, type LeftoverMatch } from "@/lib/plan/leftovers";
import type { LunchboxPrice } from "@/lib/plan/plan";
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
import { lunchboxesHref, recipeHref, type LunchboxMode } from "@/lib/recipes/href";
import { useStuck } from "@/lib/useStuck";
import { useWeek, type WeekState } from "@/lib/useWeek";
import type { Week } from "@/lib/week";
import { DishIcon } from "./DishIcon";
import { ErrorNotice } from "./ErrorNotice";
import { FilterMenu } from "./FilterMenu";
import { OwnFinds } from "./OwnItems";
import { PickerChoice, pickerClass } from "./Picker";
import { RecipeDrawer } from "./RecipeDrawer";
import { Segmented, type Segment } from "./Segmented";
import { useDrawerAddress } from "./useDrawerAddress";
import { useLunchboxMode } from "./useLunchboxMode";
import { ViewSlide } from "./ViewSlide";
import styles from "./WeeklyLunchboxes.module.css";

/** The name of Mina fynd's list of recipes. */
export const FINDS_LABEL = "Recept till dina varor";

/** Recipes shown at first, and added by each "Visa fler". */
const PAGE_SIZE = 10;

/** The cards that can be above the fold: two rows of three on a wide screen, three rows of two on a phone. */
const ABOVE_THE_FOLD = 6;

interface WeeklyLunchboxesProps {
  store: SelectedStore;
  onChangeStore: () => void;
}

/** The heading, and the page's title, of each mode. */
export const MODE_TITLES: Readonly<Record<LunchboxMode, string>> = {
  offers: "Veckans matlådor",
  fynd: "Mina fynd",
};

const MODES: readonly Segment<LunchboxMode>[] = [
  { value: "offers", label: "Veckans erbjudanden" },
  { value: "fynd", label: "Mina fynd" },
];

/** Lunchbox recipes from the store's offers, or from the visitor's own items (Mina fynd); a new store starts over. */
export function WeeklyLunchboxes({ store, onChangeStore }: WeeklyLunchboxesProps) {
  return <LunchboxIdeas key={storeKey(store)} store={store} onChangeStore={onChangeStore} />;
}

/**
 * The heading, the store and the mode stay; what is under them slides like a tab switch when the mode changes
 * (ViewSlide, keyed by the mode). Only the mode on show loads anything: Mina fynd opened directly costs no search
 * of the week's recipes.
 */
function LunchboxIdeas({ store, onChangeStore }: WeeklyLunchboxesProps) {
  const { mode, change } = useLunchboxMode(MODE_TITLES);
  return (
    <section className={styles.section} aria-labelledby="lunchboxes-title">
      <h1 id="lunchboxes-title" className={styles.title}>
        {MODE_TITLES[mode]}
      </h1>
      <button
        type="button"
        className={styles.store}
        data-testid="chosen-store"
        aria-label={`${store.name}, byt butik`}
        onClick={onChangeStore}
      >
        {store.name}
      </button>
      <div className={styles.mode}>
        <Segmented label="Recept från" segments={MODES} value={mode} onChange={change} tour="own" />
      </div>
      <ViewSlide key={mode}>
        <div>{mode === "fynd" ? <OwnFinds store={store} /> : <WeekMode store={store} />}</div>
      </ViewSlide>
    </section>
  );
}

function WeekMode({ store }: { store: SelectedStore }) {
  const { state, retry } = useWeek(store);
  return <WeekBody store={store} state={state} onRetry={retry} />;
}

function WeekBody({ store, state, onRetry }: { store: SelectedStore; state: WeekState; onRetry: () => void }) {
  if (state.status === "loading") return <RecipeSkeleton status="Laddar veckans matlådor" label="Matlådeidéer" tools />;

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
 * The list's shape while its recipes load: with `tools`, the toolbar, and rows like the real cards, with a shimmer
 * that stops under reduced motion. A week this page load already has shows at once, without it. `status` is what a
 * screen reader hears meanwhile, and `label` the list's name.
 */
export function RecipeSkeleton({ status, label, tools = false }: { status: string; label: string; tools?: boolean }) {
  return (
    <>
      <p className={styles.visuallyHidden} role="status">
        {status}
      </p>
      {tools && (
        <div className={styles.skeletonTools} aria-hidden="true">
          <span className={styles.skeletonControl} />
          <span className={styles.skeletonControls}>
            <span className={styles.skeletonControl} />
            <span className={styles.skeletonControl} />
          </span>
        </div>
      )}
      <ol className={styles.list} aria-label={label} aria-busy="true">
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
  const { open, opened, closed: closeAddress } = useDrawerAddress(lunchboxesHref("offers"));
  const listRef = useRef<HTMLOListElement>(null);
  const { plan } = useStorePlan(store);
  const matches = useMemo(() => leftoverMatches(plan, week.recipes, week.pantry), [plan, week]);

  const closed = (id: string, byVisitor: boolean) => {
    closeAddress(byVisitor);
    focusCard(listRef.current, id);
  };

  return (
    <>
      <RecipeList recipes={week.recipes} matches={matches} listRef={listRef} onOpen={opened} />
      <RecipeDrawer store={store} week={week} id={open} onClosed={closed} />
    </>
  );
}

/** Back on the card whose recipe the drawer showed, once it closed. */
export function focusCard(list: HTMLElement | null, id: string) {
  list?.querySelector<HTMLElement>(`[data-recipe-id="${CSS.escape(id)}"]`)?.focus();
}

interface RecipeListProps {
  recipes: readonly Recipe[];
  /** The recipes outside the basket that would use its leftovers, by id. */
  matches: Map<string, LeftoverMatch>;
  listRef: Ref<HTMLOListElement>;
  /** A card opened its recipe, in this page. */
  onOpen: () => void;
  /**
   * Mina fynd: no search field (its own field for items stands above), the list named for the visitor's items, and
   * each card opens its recipe in Mina fynd's drawer. The tour points at Veckans erbjudanden's first card only.
   */
  finds?: boolean;
}

/** Search, a filter menu and a sort order over the recipes, shown PAGE_SIZE at a time. */
export function RecipeList({ recipes, matches, listRef, onOpen, finds = false }: RecipeListProps) {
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
      <div className={styles.tools} data-stuck={stuck || undefined} data-tour-cover="">
        {!finds && (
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
        )}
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
        <ol ref={listRef} className={styles.list} aria-label={finds ? FINDS_LABEL : "Matlådeidéer"}>
          {visible.slice(0, shown).map((recipe, index) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              match={matches.get(recipe.id)}
              onOpen={onOpen}
              tour={!finds && index === 0}
              eager={index < ABOVE_THE_FOLD}
              href={recipeHref(recipe.id, finds ? "fynd" : "offers")}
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
 * where there is a price, "N på rea" on top, a mark when it would use the basket's leftovers or (Mina fynd) which
 * of the visitor's items it uses, and "Välj" at the bottom. "Välj" is the card's one control: its link covers the whole card, so a tap anywhere opens the recipe, and a
 * screen reader hears one link, "Välj Linssoppa". The rest is one tap away, in the drawer, which opens over the list
 * where it stands: no slide, no scroll to the top.
 */
export function RecipeCard({
  recipe,
  match,
  onOpen,
  tour,
  eager,
  href = recipeHref(recipe.id),
  action = "Välj",
  price,
  note,
  saleTag = true,
  children,
}: {
  recipe: Recipe;
  match?: LeftoverMatch;
  onOpen: () => void;
  /** The card the tour points at: the first. */
  tour: boolean;
  /** Its icon loads at once (DishIcon). */
  eager: boolean;
  /** The address of its drawer, in the view the card is in. */
  href?: string;
  /** What its button says. */
  action?: string;
  /**
   * The price per lunchbox to show instead of the recipe's own (demo mode): one saved for the basket, or null
   * for "Pris saknas" when none was.
   */
  price?: LunchboxPrice | null;
  /** A line under the time and price: "8 matlådor". */
  note?: string;
  /** "3 på rea" at the top, for choosing: Laga, where the shopping is done, leaves it out. */
  saleTag?: boolean;
  /** Controls of its own above the link that covers the card, such as Laga's ✕. */
  children?: ReactNode;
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
        <RecipeFacts recipe={recipe} price={price} />
        {note && <p className={styles.facts}>{note}</p>}
        {match && <p className={styles.rest}>{restText(match)}</p>}
        {recipe.ownItems && recipe.ownItems.length > 0 && <p className={styles.rest}>{usesText(recipe.ownItems)}</p>}
      </div>
      <Link
        className={styles.choose}
        href={href}
        scroll={false}
        onNavigate={onOpen}
        data-recipe-id={recipe.id}
      >
        <span className={styles.chooseFace}>{action}</span>
        <span className={styles.visuallyHidden}> {recipe.title}</span>
      </Link>
      {saleTag && onSale > 0 && <span className={styles.tag}>{onSale} på rea</span>}
      {children}
    </li>
  );
}

/** "40 min · ≈ 27 kr/matlåda": the time and, where there is one (demo mode), the price per lunchbox, on one row.
 * On a phone's narrow card "/matlåda" is hidden to the eye only: "40 min · ≈ 27 kr". A price given (Laga's)
 * takes the recipe's place, and a null one says "Pris saknas". */
function RecipeFacts({ recipe, price: given }: { recipe: Recipe; price?: LunchboxPrice | null }) {
  const minutes = recipe.minutes.total;
  const amount = given === undefined ? recipe.cost && kronor(recipe.cost.perServing) : given && priceText(given);
  const price = amount && (
    <>
      {amount}
      <span className={styles.unit}>/matlåda</span>
    </>
  );
  const missing = given === null;
  if (!minutes && !price && !missing) return null;

  return (
    <p className={styles.facts}>
      {Boolean(minutes) && <span>{minutes} min</span>}
      {/* The spaces are for the text a screen reader reads: a flex row draws none of them. */}
      {Boolean(minutes) && (price || missing) && (
        <>
          {" "}
          <span aria-hidden="true">
            ·
          </span>{" "}
        </>
      )}
      {price && <span className={styles.price}>{price}</span>}
      {missing && <span>Pris saknas</span>}
    </p>
  );
}

/** A saved price as Klart shows it: exact in demo mode, "≈" with real data, where only the offers have one. */
function priceText({ kronor: amount, exact }: LunchboxPrice): string {
  return exact ? wholeKronor(amount) : kronor(amount);
}

/**
 * "använder din rest av nötfärs"; in demo mode, where every product has a price, what a lunchbox costs with the
 * leftovers taken as bought already instead: "≈ 26 kr/matlåda med din rest", short enough for a phone's line.
 */
function restText({ leftover, perServing }: LeftoverMatch): string {
  return perServing === null ? `använder din rest av ${leftover.name}` : `${kronor(perServing)}/matlåda med din rest`;
}

/** "Använder: kycklingfilé, paprika": the visitor's own items the recipe uses, in the order they were added. */
function usesText(items: readonly string[]): string {
  return `Använder: ${items.map((item) => item.toLocaleLowerCase("sv-SE")).join(", ")}`;
}
