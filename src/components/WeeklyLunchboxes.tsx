"use client";

import { useCallback, useEffect, useState } from "react";
import { offersToIngredients } from "@/lib/offers/ingredients";
import { getOfferLoader } from "@/lib/offers/source";
import { fetchIdeas, type Idea } from "@/lib/recipes/client";
import type { SelectedStore } from "@/lib/stores/selection";
import { storeKey } from "@/lib/stores/types";
import styles from "./WeeklyLunchboxes.module.css";

const loadOffers = getOfferLoader();

type IdeasState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; ingredients: string[]; ideas: Idea[]; page: number; hasMore: boolean; loadingMore: boolean };

interface WeeklyLunchboxesProps {
  store: SelectedStore;
  onChangeStore: () => void;
}

/** Lunchbox ideas from the store's offers; a new store starts over from its first page. */
export function WeeklyLunchboxes({ store, onChangeStore }: WeeklyLunchboxesProps) {
  return <LunchboxIdeas key={storeKey(store)} store={store} onChangeStore={onChangeStore} />;
}

function LunchboxIdeas({ store, onChangeStore }: WeeklyLunchboxesProps) {
  const { state, retry, loadMore } = useIdeas(store);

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
      <IdeasBody state={state} onRetry={retry} onLoadMore={loadMore} />
    </section>
  );
}

function useIdeas(store: SelectedStore) {
  const [state, setState] = useState<IdeasState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadFirstPage(store)
      .then((next) => !cancelled && setState(next))
      .catch((error: unknown) => !cancelled && setState({ status: "error", message: errorMessage(error) }));
    return () => {
      cancelled = true;
    };
  }, [store, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const loadMore = useCallback(async () => {
    if (state.status !== "ready" || state.loadingMore) return;
    setState({ ...state, loadingMore: true });
    try {
      const next = await fetchIdeas(state.ingredients, state.page + 1);
      setState({
        ...state,
        ideas: [...state.ideas, ...next.recipes],
        page: next.page,
        hasMore: next.hasMore,
        loadingMore: false,
      });
    } catch (error) {
      setState({ status: "error", message: errorMessage(error) });
    }
  }, [state]);

  return { state, retry, loadMore };
}

async function loadFirstPage(store: SelectedStore): Promise<IdeasState> {
  const ingredients = offersToIngredients(await loadOffers(store));
  if (ingredients.length === 0) {
    return { status: "ready", ingredients, ideas: [], page: 1, hasMore: false, loadingMore: false };
  }
  const first = await fetchIdeas(ingredients, 1);
  return {
    status: "ready",
    ingredients,
    ideas: first.recipes,
    page: first.page,
    hasMore: first.hasMore,
    loadingMore: false,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Okänt fel.";
}

interface IdeasBodyProps {
  state: IdeasState;
  onRetry: () => void;
  onLoadMore: () => void;
}

function IdeasBody({ state, onRetry, onLoadMore }: IdeasBodyProps) {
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

  if (state.ideas.length === 0) {
    return (
      <p className={styles.status} role="status">
        Inga lunch- eller middagsrecept matchade veckans erbjudanden.
      </p>
    );
  }

  return (
    <>
      <ol className={styles.list} aria-label="Matlådeidéer">
        {state.ideas.map((idea) => (
          <IdeaCard key={idea.id} idea={idea} />
        ))}
      </ol>
      {state.hasMore && (
        <button type="button" className={styles.button} onClick={onLoadMore} disabled={state.loadingMore}>
          {state.loadingMore ? "Hämtar fler…" : "Visa fler"}
        </button>
      )}
    </>
  );
}

function IdeaCard({ idea }: { idea: Idea }) {
  return (
    <li className={styles.card}>
      <a className={styles.cardTitle} href={idea.url} target="_blank" rel="noopener noreferrer">
        {idea.title}
        <span className={styles.visuallyHidden}> (öppnas i ny flik)</span>
      </a>
      {idea.source && <p className={styles.source}>Från {idea.source}</p>}
      {idea.matchedIngredients.length > 0 && (
        <p className={styles.matched}>
          <span className={styles.tag}>På rea</span> {idea.matchedIngredients.join(", ")}
        </p>
      )}
      {idea.missingIngredients.length > 0 && (
        <p className={styles.missing}>Behöver även: {idea.missingIngredients.join(", ")}</p>
      )}
    </li>
  );
}
