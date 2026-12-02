"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { searchStores } from "@/lib/stores/search";
import type { SelectedStore } from "@/lib/stores/selection";
import { getStoreSource } from "@/lib/stores/source";
import { chainLabel, storeKey, type Store } from "@/lib/stores/types";
import { useSelectedStore } from "@/lib/stores/useSelectedStore";
import styles from "./StorePicker.module.css";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; stores: Store[] }
  | { status: "error"; message: string };

const source = getStoreSource();

export function StorePicker() {
  const { selected, select, clear } = useSelectedStore();
  const { state, retry } = useStores();

  return (
    <section className={styles.box} aria-labelledby="store-picker-title">
      <h2 id="store-picker-title" className={styles.title}>
        {selected ? "Din matbutik" : "Välj din matbutik"}
      </h2>
      {source.kind === "mock" && (
        <p className={styles.notice} data-testid="mock-notice">
          Exempeldata: riktiga butiker kopplas in via Primat.
        </p>
      )}
      {selected ? (
        <ChosenStore store={selected} onChange={clear} />
      ) : (
        <StoreSearch state={state} onRetry={retry} onSelect={select} />
      )}
    </section>
  );
}

function useStores() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    source
      .load()
      .then((stores) => !cancelled && setState({ status: "ready", stores }))
      .catch((error: unknown) => !cancelled && setState({ status: "error", message: errorMessage(error) }));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Okänt fel.";
}

interface StoreSearchProps {
  state: LoadState;
  onRetry: () => void;
  onSelect: (store: Store) => void;
}

function StoreSearch({ state, onRetry, onSelect }: StoreSearchProps) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const results = useMemo(
    () => (state.status === "ready" ? searchStores(state.stores, query) : []),
    [state, query],
  );

  if (state.status === "error") {
    return (
      <div role="alert" className={styles.error}>
        <p>Kunde inte hämta butiker. {state.message}</p>
        <button type="button" className={styles.secondary} onClick={onRetry}>
          Försök igen
        </button>
      </div>
    );
  }

  return (
    <div className={styles.search}>
      <label htmlFor={inputId} className={styles.label}>
        Sök på butik, ort eller postnummer
      </label>
      <input
        id={inputId}
        type="search"
        className={styles.input}
        placeholder="t.ex. Uppsala eller Willys"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        disabled={state.status === "loading"}
      />
      <p className={styles.status} role="status" aria-live="polite">
        {searchStatus(state.status, query, results.length)}
      </p>
      {results.length > 0 && (
        <ul className={styles.results} aria-label="Sökresultat">
          {results.map((store) => (
            <li key={storeKey(store)}>
              <button type="button" className={styles.result} onClick={() => onSelect(store)}>
                <span className={styles.chain}>{chainLabel(store.chain)}</span>
                <span className={styles.resultName}>{store.name}</span>
                <span className={styles.resultPlace}>{placeLine(store)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function searchStatus(status: LoadState["status"], query: string, count: number): string {
  if (status === "loading") return "Hämtar butiker…";
  if (!query.trim()) return "";
  if (count === 0) return "Inga butiker matchar sökningen.";
  return count === 1 ? "1 butik hittades." : `${count} butiker hittades.`;
}

function placeLine(store: Pick<Store, "address" | "city">): string {
  return [store.address, store.city].filter(Boolean).join(", ");
}

function ChosenStore({ store, onChange }: { store: SelectedStore; onChange: () => void }) {
  return (
    <div className={styles.chosen} data-testid="chosen-store">
      <span className={styles.chain}>{chainLabel(store.chain)}</span>
      <p className={styles.chosenName}>{store.name}</p>
      <p className={styles.resultPlace}>{placeLine(store)}</p>
      <p className={styles.next}>Veckans matlådor från butikens erbjudanden kommer här.</p>
      <button type="button" className={styles.secondary} onClick={onChange}>
        Byt butik
      </button>
    </div>
  );
}
