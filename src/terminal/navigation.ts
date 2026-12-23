import { useCallback, useEffect, useRef, useState } from "react";

interface NavState {
  input?: string;
  bare?: boolean;
}

export interface PageLocation {
  pathname: string;
  key: string;
  state?: NavState;
}

function current(pathname: string): PageLocation {
  const entry = typeof window === "undefined" ? null : window.history.state;
  return { pathname, key: entry?.key ?? "initial", state: { bare: entry?.bare } };
}

/** Each history entry recalls a transcript block. Keep raw prompts in memory only. */
export function usePageHistory(initialPath: string) {
  const [page, setPage] = useState(() => current(initialPath));
  useEffect(() => {
    const restore = () => setPage(current(window.location.pathname));
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  const navigate = useCallback((pathname: string, { state, replace }: { state: NavState; replace?: boolean }) => {
    // Registry paths are root-relative. History must never navigate away from this site.
    const target = new URL(pathname, window.location.origin);
    if (target.origin !== window.location.origin || target.pathname !== pathname) throw new Error("Invalid terminal path");
    const key = crypto.getRandomValues(new Uint32Array(3)).join("-");
    const entry = { key, bare: state.bare };
    if (replace) window.history.replaceState(entry, "", target);
    else window.history.pushState(entry, "", target);
    setPage({ pathname, key, state });
  }, []);

  return [page, navigate] as const;
}

/**
 * For a view that takes the whole screen without a page of its own (the
 * noodle bowl, the focus sanctuary): Back closes it, instead of leaving the
 * page it was opened from. Closed any other way, it takes its history entry
 * with it. The entry keeps the page's key, so the transcript never moves.
 */
export function useBackCloses(open: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    window.history.pushState({ ...window.history.state, over: true }, "");
    let mine = true;
    const back = () => {
      mine = false;
      latest.current();
    };
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      if (mine && window.history.state?.over) window.history.back();
    };
  }, [open]);
}
