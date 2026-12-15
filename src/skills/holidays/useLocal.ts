import { useEffect, useState } from "react";
import { isRecord, read } from "../lib/storage";
import type { LocalData } from "./local";

/**
 * local.json, loaded the first time something needs it (a workplace is set,
 * or the workplace chooser opens) and kept for the page's life. It is bundled
 * with the site, so this never leaves the site's own origin.
 */

let loading: Promise<LocalData> | null = null;

export function loadLocal(): Promise<LocalData> {
  loading ??= import("./local.json").then((m) => m.default as unknown as LocalData);
  // a failed download can be tried again later
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

export type LocalState = { status: "idle" } | { status: "loading" } | { status: "ready"; data: LocalData } | { status: "failed" };

export function useLocal(needed: boolean): LocalState {
  const [state, setState] = useState<LocalState>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!needed || state.status === "ready") return;
    let live = true;
    setState({ status: "loading" });
    loadLocal().then(
      (data) => live && setState({ status: "ready", data }),
      () => live && setState({ status: "failed" }),
    );
    const retry = () => setAttempt((n) => n + 1);
    window.addEventListener("online", retry, { once: true });
    return () => {
      live = false;
      window.removeEventListener("online", retry);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needed, attempt]);
  return state;
}

/**
 * The place /sos remembers (act.sos), read only to offer it as a workplace
 * with one click: never assumed to be where someone works. Only codes and
 * short names; /sos stores nothing more.
 */
export function rememberedPlace(): { codes: string[]; names: string[] } | null {
  return read<{ codes: string[]; names: string[] } | null>("act.sos", null, (raw) => {
    if (!isRecord(raw) || typeof raw.place !== "string") return undefined;
    const learned = Array.isArray(raw.learned) ? raw.learned.filter(isRecord) : [];
    const codes = [raw.place, ...learned.map((p) => p.code), ...learned.map((p) => p.parent)].filter((c): c is string => typeof c === "string" && /^\d{10}$/.test(c));
    const names = learned.flatMap((p) => [p.short, p.name]).filter((n): n is string => typeof n === "string");
    return { codes, names };
  });
}
