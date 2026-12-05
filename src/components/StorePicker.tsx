"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { loadDemoData } from "@/lib/demo/data";
import { useDemoMode } from "@/lib/demo/mode";
import { DEMO_STORE_HINT, STORE_HINT } from "@/lib/stores/placeholder";
import { searchStores } from "@/lib/stores/search";
import { getStoreSource } from "@/lib/stores/source";
import { chainLabel, storeKey, type Store } from "@/lib/stores/types";
import { useSelectedStore } from "@/lib/stores/useSelectedStore";
import { staticPlaceholder } from "@/lib/typing";
import { useSpaceBelow } from "@/lib/useSpaceBelow";
import { useTypingPlaceholder } from "@/lib/useTypingPlaceholder";
import styles from "./StorePicker.module.css";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; stores: Store[] }
  | { status: "error"; message: string };

const source = getStoreSource();

/** Where picking a store leads. */
const LIST = "/matlador/";

/** Picking a store remembers it and moves on to that store's lunchbox view. */
export function StorePicker() {
  const { select } = useSelectedStore();
  const { state, retry } = useStores();
  const router = useRouter();

  // The landing has no link to the list, so nothing would fetch the list's code before the tap, and the navigation
  // would wait for it after the tap (matlador/page.tsx).
  useEffect(() => {
    router.prefetch(LIST);
  }, [router]);

  const choose = useCallback(
    (store: Store) => {
      select(store);
      router.push(LIST, { transitionTypes: ["nav-forward"] });
    },
    [select, router],
  );

  return (
    <section className={styles.box} aria-labelledby="store-picker-title">
      <h2 id="store-picker-title" className={styles.title}>
        Välj din matbutik
      </h2>
      <StoreSearch state={state} onRetry={retry} onSelect={choose} />
    </section>
  );
}

function useStores() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const { on: demo } = useDemoMode();

  useEffect(() => {
    let cancelled = false;
    (demo ? loadDemoData().then((data) => data.stores) : source.load())
      .then((stores) => !cancelled && setState({ status: "ready", stores }))
      .catch((error: unknown) => !cancelled && setState({ status: "error", message: errorMessage(error) }));
    return () => {
      cancelled = true;
    };
  }, [demo, attempt]);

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
  const [focused, setFocused] = useState(false);
  const hint = useDemoMode().on ? DEMO_STORE_HINT : STORE_HINT;
  const typed = useTypingPlaceholder(hint, { enabled: !focused && query === "" });
  const results = useMemo(
    () => (state.status === "ready" ? searchStores(state.stores, query) : []),
    [state, query],
  );

  const searchRef = useSpaceBelow<HTMLDivElement>(results.length > 0, MIN_LIST_PX);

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
    <div className={styles.search} ref={searchRef} data-tour="store-search">
      <input
        id={inputId}
        type="search"
        aria-label="Sök på butik, ort eller postnummer"
        className={styles.input}
        placeholder={staticPlaceholder(hint)}
        data-typing={typed !== null || undefined}
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => event.key === "Escape" && setQuery("")}
        disabled={state.status === "loading"}
      />
      {/* The typing is drawn over the field for the eye only: the placeholder itself stays the static hint, so a
          screen reader never hears half a word or a hint that keeps changing. */}
      {typed !== null && (
        <span className={styles.typed} aria-hidden="true" data-testid="typing-placeholder">
          {typed}
        </span>
      )}
      <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m15.5 15.5 5 5" />
      </svg>
      <p className={styles.visuallyHidden} role="status" aria-live="polite">
        {searchStatus(state.status, query, results.length)}
      </p>
      {/* Floats over the page, so a long list never pushes the layout down. */}
      {results.length > 0 && (
        <ul className={styles.results} aria-label="Sökresultat" data-tour-part="">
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
      {state.status === "ready" && query.trim() && results.length === 0 && (
        <p className={`${styles.results} ${styles.empty}`} aria-hidden="true" data-tour-part="">
          Inga butiker matchar.
        </p>
      )}
    </div>
  );
}

/** About one and a half results: the list never gets shorter than this. */
const MIN_LIST_PX = 110;

function searchStatus(status: LoadState["status"], query: string, count: number): string {
  if (status === "loading") return "Hämtar butiker…";
  if (!query.trim()) return "";
  if (count === 0) return "Inga butiker matchar sökningen.";
  return count === 1 ? "1 butik hittades." : `${count} butiker hittades.`;
}

function placeLine(store: Pick<Store, "address" | "city">): string {
  return [store.address, store.city].filter(Boolean).join(", ");
}
