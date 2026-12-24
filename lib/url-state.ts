import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";

type Changes = Record<string, string | number | null>;

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

function writeAddress(changes: Changes, addToHistory: boolean, hash = "") {
  const params = new URLSearchParams(window.location.search);
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) params.delete(name);
    else params.set(name, String(value));
  }
  const search = params.size ? `?${params}` : "";
  if (search === window.location.search) return;
  const address = `${window.location.pathname}${search}${hash}`;
  if (addToHistory) window.history.pushState(null, "", address);
  else window.history.replaceState(null, "", address);
  listeners.forEach((listener) => listener());
}

export function clearFilters(addToHistory = false) {
  writeAddress(Object.fromEntries([...new URLSearchParams(window.location.search).keys()].map((name) => [name, null])), addToHistory, window.location.hash);
}

let clearNext = false;

/** Clears the filters of the next page that opens, unless the visitor goes Back or Forward first. */
export function clearFiltersOnArrival() {
  clearNext = true;
  window.addEventListener("popstate", () => { clearNext = false; }, { once: true });
}

/** Keeps a page's filters in its address, so Back, reload and shared links open the same view. */
export function useUrlState() {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  useLayoutEffect(() => {
    if (!clearNext) return;
    clearNext = false;
    clearFilters();
  }, []);
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const setParams = useCallback((changes: Changes, addToHistory = false) => writeAddress(changes, addToHistory), []);
  return [params, setParams] as const;
}

/** The same for a text box. The address follows once typing pauses, because browsers limit how often it can change. */
export function useUrlText(name: string, fallback = "") {
  const [params] = useUrlState();
  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    if (typed === null) return;
    const timer = window.setTimeout(() => {
      writeAddress({ [name]: typed === fallback ? null : typed }, false);
      setTyped(null);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [name, typed, fallback]);
  return [typed ?? params.get(name) ?? fallback, setTyped] as const;
}
