"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { loadDemoData } from "@/lib/demo/data";
import { useDemoMode } from "@/lib/demo/mode";
import { searchStores } from "@/lib/stores/search";
import { getStoreSource } from "@/lib/stores/source";
import { chainLabel, storeKey, type Store } from "@/lib/stores/types";
import { useSelectedStore } from "@/lib/stores/useSelectedStore";
import styles from "./StorePicker.module.css";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; stores: Store[] }
  | { status: "error"; message: string };

const source = getStoreSource();

/** Picking a store remembers it and moves on to that store's lunchbox view. */
export function StorePicker() {
  const { select } = useSelectedStore();
  const { state, retry } = useStores();
  const router = useRouter();

  const choose = useCallback(
    (store: Store) => {
      select(store);
      router.push("/matlador/", { transitionTypes: ["nav-forward"] });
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
  const results = useMemo(
    () => (state.status === "ready" ? searchStores(state.stores, query) : []),
    [state, query],
  );

  const searchRef = useSpaceBelow(results.length > 0);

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
    <div className={styles.search} ref={searchRef}>
      <input
        id={inputId}
        type="search"
        aria-label="Sök på butik, ort eller postnummer"
        className={styles.input}
        placeholder="t.ex. Uppsala eller Willys"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && setQuery("")}
        disabled={state.status === "loading"}
      />
      <p className={styles.visuallyHidden} role="status" aria-live="polite">
        {searchStatus(state.status, query, results.length)}
      </p>
      {/* Floats over the page, so a long list never pushes the layout down. */}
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
      {state.status === "ready" && query.trim() && results.length === 0 && (
        <p className={`${styles.results} ${styles.empty}`} aria-hidden="true">
          Inga butiker matchar.
        </p>
      )}
    </div>
  );
}

/** Room left under the search box, so the open list ends inside the window instead of growing the page. */
function useSpaceBelow(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!open || !element) return;
    // The visual viewport shrinks when a phone's keyboard opens; the window does not.
    const viewport = window.visualViewport;
    const measure = () => {
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const space = bottom - element.getBoundingClientRect().bottom - LIST_MARGIN_PX;
      element.style.setProperty("--space-below", `${Math.max(space, MIN_LIST_PX)}px`);
    };
    measure();
    const target = viewport ?? window;
    target.addEventListener("resize", measure);
    return () => target.removeEventListener("resize", measure);
  }, [open]);

  return ref;
}

/** The gap above and below the list. */
const LIST_MARGIN_PX = 22;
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
