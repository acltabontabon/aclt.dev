import { startTransition, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { write } from "@/skills/lib/storage";
import { merge } from "./facts";
import { GithubContext, INITIAL, newest, readStored, SNAPSHOT, STORAGE_KEY, type GithubState, type Stored } from "./state";
import { isFresh, sync } from "./sync";

/** Holds the GitHub facts for the whole terminal. See ./state.ts for the layers. */
export function GithubProvider({ repos, children }: { repos: string[]; children: ReactNode }) {
  const [state, setState] = useState<GithubState>(INITIAL);
  const started = useRef(false);
  const want = useCallback(() => {
    if (started.current || typeof window === "undefined") return;
    started.current = true;
    // transitions: a dehydrated part of the page hydrates before it updates
    const update = (patch: Partial<GithubState>) => startTransition(() => setState((current) => ({ ...current, ...patch })));
    const run = async () => {
      const stored = readStored();
      const known = merge(SNAPSHOT, stored.facts);
      if (Object.keys(stored.facts.repos).length > 0) update({ facts: known });
      const now = Date.now();
      if (isFresh(known, repos, now) || (stored.blockedUntil !== undefined && stored.blockedUntil > now)) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;

      update({ syncing: true });
      const result = await sync(repos, known, { now });
      write(STORAGE_KEY, { facts: result.facts, blockedUntil: result.blockedUntil } satisfies Stored);
      const before = newest(known);
      const arrived = [...newest(result.facts)].filter(([key, tag]) => tag && before.get(key) !== tag).map(([key]) => key);
      update({ facts: result.facts, syncing: false, failed: result.failed, arrived });
    };
    // after the page has settled: never in the way of the first paint
    window.setTimeout(() => void run(), 300);
  }, [repos]);

  const value = useMemo(() => ({ ...state, want }), [state, want]);
  return <GithubContext.Provider value={value}>{children}</GithubContext.Provider>;
}

