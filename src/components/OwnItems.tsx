"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from "react";
import type { Pantry } from "@/lib/offers/ingredients";
import { withOwnRecipes } from "@/lib/own/basket";
import { MAX_OWN_ITEMS, type OwnMatch } from "@/lib/own/items";
import type { OwnResult } from "@/lib/own/load";
import { matchingRecipes } from "@/lib/own/search";
import { useOwnItems } from "@/lib/own/useOwnItems";
import { useOwnRecipes, type OwnState } from "@/lib/own/useOwnRecipes";
import { leftoverMatches } from "@/lib/plan/leftovers";
import { useStorePlan } from "@/lib/plan/usePlan";
import { lunchboxesHref } from "@/lib/recipes/href";
import type { SelectedStore } from "@/lib/stores/selection";
import type { Week } from "@/lib/week";
import { ErrorNotice } from "./ErrorNotice";
import { RecipeDrawer } from "./RecipeDrawer";
import { Segmented, type Segment } from "./Segmented";
import { useDrawerAddress } from "./useDrawerAddress";
import { FINDS_LABEL, focusCard, RecipeList, RecipeSkeleton } from "./WeeklyLunchboxes";
import lunch from "./WeeklyLunchboxes.module.css";
import styles from "./OwnItems.module.css";

const MATCHES: readonly Segment<OwnMatch>[] = [
  { value: "any", label: "Någon av varorna" },
  { value: "all", label: "Alla varor" },
];

const NO_OFFERS: Pantry = new Map();

/**
 * Mina fynd, Matlådor's second mode: recipes for items the visitor enters, such as the store's clearance shelf,
 * with or without the week's offers. Top to bottom: the field, the items, "Någon av varorna | Alla varor", the
 * switch, "Visa recept", then the list as Veckans erbjudanden shows it, with its filter and sort.
 */
export function OwnFinds({ store }: { store: SelectedStore }) {
  const { open, opened, closed: closeAddress } = useDrawerAddress(lunchboxesHref("fynd"));
  const { own, add, remove, setMatch, setWithOffers } = useOwnItems();
  const { state, current, show } = useOwnRecipes(store, own.items, own.withOffers);
  const { plan } = useStorePlan(store);
  const listRef = useRef<HTMLOListElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const result = state.status === "ready" ? state.result : null;

  // The drawer finds the recipes found, and the basket's own ones, so Veckan's link to one opens without a search.
  const week = useMemo<Week>(
    () => ({ recipes: [...withOwnRecipes(result?.recipes ?? [], plan)], pantry: result?.pantry ?? NO_OFFERS }),
    [result, plan],
  );

  const closed = (id: string, byVisitor: boolean) => {
    closeAddress(byVisitor);
    focusCard(listRef.current, id);
  };

  return (
    <>
      <AddItem full={own.items.length >= MAX_OWN_ITEMS} fieldRef={fieldRef} onAdd={add} />
      <ItemChips items={own.items} fieldRef={fieldRef} onRemove={remove} />
      <div className={styles.choices}>
        <Segmented label="Recepten ska använda" segments={MATCHES} value={own.match} onChange={setMatch} />
        <OffersSwitch on={own.withOffers} onChange={setWithOffers} />
        {/* Quiet, not gone, while the recipes shown are for these items: the focus stays on it after a press. */}
        {own.items.length > 0 && (
          <button
            type="button"
            className={styles.show}
            aria-disabled={current || undefined}
            onClick={() => !current && show()}
          >
            Visa recept
          </button>
        )}
      </div>
      {own.items.length === 0 ? (
        <p className={lunch.status}>Lägg in varor du har hittat, så letar vi recept till dem.</p>
      ) : (
        <OwnResults store={store} state={state} match={own.match} listRef={listRef} onOpen={opened} onRetry={show} />
      )}
      <RecipeDrawer store={store} week={week} id={open} onClosed={closed} />
    </>
  );
}

/** The field and "Lägg till": Enter or the button adds what is typed as a chip, and the field is ready for the next. */
interface AddItemProps {
  full: boolean;
  fieldRef: RefObject<HTMLInputElement | null>;
  onAdd: (text: string) => void;
}

function AddItem({ full, fieldRef, onAdd }: AddItemProps) {
  const [text, setText] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    onAdd(text);
    setText("");
    fieldRef.current?.focus();
  };

  return (
    <form className={styles.add} onSubmit={submit}>
      <input
        ref={fieldRef}
        type="text"
        className={styles.field}
        aria-label="Lägg till en vara"
        placeholder={full ? `Högst ${MAX_OWN_ITEMS} varor` : "t.ex. kycklingfilé"}
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint="enter"
        disabled={full}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" className={styles.addButton} disabled={full}>
        Lägg till
      </button>
    </form>
  );
}

/**
 * The visitor's items, each with a button that takes it away ("Ta bort paprika"). The focus goes on to the next
 * item's button, or back to the field once none is left.
 */
interface ItemChipsProps {
  items: readonly string[];
  fieldRef: RefObject<HTMLInputElement | null>;
  onRemove: (item: string) => void;
}

function ItemChips({ items, fieldRef, onRemove }: ItemChipsProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const focusNext = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const next = focusNext.current;
    if (next === undefined) return;
    focusNext.current = undefined;
    const button = next && listRef.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(next)}"]`);
    (button || fieldRef.current)?.focus();
  }, [items, fieldRef]);

  if (items.length === 0) return null;
  return (
    <ul ref={listRef} className={styles.chips} aria-label="Dina varor">
      {items.map((item, index) => (
        <li key={item} className={styles.chip}>
          <span>{item}</span>
          <button
            type="button"
            className={styles.remove}
            aria-label={`Ta bort ${item}`}
            data-item={item}
            onClick={() => {
              focusNext.current = items[index + 1] ?? items[index - 1] ?? null;
              onRemove(item);
            }}
          >
            <svg className={styles.cross} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** "Ta med veckans erbjudanden": a pane of glass like the Demo switch. It counts from the next "Visa recept". */
function OffersSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={styles.switch} onClick={() => onChange(!on)}>
      <span className={styles.track} aria-hidden="true">
        <span className={styles.thumb} />
      </span>
      Ta med veckans erbjudanden
    </button>
  );
}

interface OwnResultsProps {
  store: SelectedStore;
  state: OwnState;
  match: OwnMatch;
  listRef: RefObject<HTMLOListElement | null>;
  onOpen: () => void;
  onRetry: () => void;
}

/** Nothing until the first press; then the skeleton, the error notice, "no recipe" or the list. */
function OwnResults({ store, state, match, listRef, onOpen, onRetry }: OwnResultsProps) {
  if (state.status === "idle") return null;
  if (state.status === "loading") return <RecipeSkeleton status="Letar recept till dina varor" label={FINDS_LABEL} tools />;
  if (state.status === "error") {
    return (
      <div className={lunch.notice}>
        <ErrorNotice surface="own" failure={state.failure} onRetry={onRetry} />
      </div>
    );
  }
  return <OwnRecipes store={store} result={state.result} match={match} listRef={listRef} onOpen={onOpen} />;
}

interface OwnRecipesProps {
  store: SelectedStore;
  result: OwnResult;
  match: OwnMatch;
  listRef: RefObject<HTMLOListElement | null>;
  onOpen: () => void;
}

/** What the last press found, narrowed at once by "Någon av varorna | Alla varor", in Veckans erbjudanden's list. */
function OwnRecipes({ store, result, match, listRef, onOpen }: OwnRecipesProps) {
  const { plan } = useStorePlan(store);
  const recipes = useMemo(() => matchingRecipes(result.recipes, match, result.items.length), [result, match]);
  const matches = useMemo(() => leftoverMatches(plan, recipes, result.pantry), [plan, recipes, result]);

  if (recipes.length === 0) {
    return (
      <p className={lunch.status} role="status">
        Inga recept matchade dina varor.
      </p>
    );
  }
  return <RecipeList recipes={recipes} matches={matches} listRef={listRef} onOpen={onOpen} finds />;
}
