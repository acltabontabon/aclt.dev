import { useCallback, useEffect, useRef, useState } from "react";
import { useStored } from "../lib/storage";
import { loadAtlas, teach } from "./places/areas";
import { CITY_LIMIT, locate, refine, type Fix, type Located, type Resolution } from "./places/locate";
import { chain, isFixed, isPlace, learn, placeOf, PH, type Place } from "./places/places";

/**
 * Where the directory is looking, and where the visitor is: nationwide until
 * they say otherwise, by choosing a place or by letting the device locate them.
 *
 * Stored on this device (act.sos): the place they chose (a city, or a
 * barangay with the names that lead to it, so it can be said offline). Never
 * a position: a fix lives in memory for the message and is gone with the
 * page. The place is worked out here, from outlines bundled with the page
 * and finer ones fetched from this site; no geocoding service is asked.
 */

export interface SosPrefs {
  place?: string;
  /** The chosen place and its parents when they come from an area file rather than the fixed list. */
  learned?: Place[];
}

export const SOS_KEY = "act.sos";

export function cleanPrefs(raw: unknown): SosPrefs | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { place, learned } = raw as SosPrefs;
  const names = Array.isArray(learned) ? learned.filter(isPlace).slice(0, 4) : [];
  const known = typeof place === "string" && place !== PH && (placeOf(place) || names.some((p) => p.code === place));
  if (!known) return {};
  return names.length ? { place, learned: names } : { place };
}

/** What has to be stored for a place to be said again offline: the learned part of its chain. */
export function learnedChain(code: string): Place[] {
  return chain(code).filter((p) => p.code !== PH && !isFixed(p.code));
}

function useSosPrefs() {
  return useStored<SosPrefs>(SOS_KEY, {}, cleanPrefs);
}

/**
 * How the directory came to be looking where it is. "confirmed": the
 * visitor's own choice, and their location is there too (picked from the
 * places it could be, or inside the one they had chosen).
 */
type Source = "default" | "chosen" | "remembered" | "confirmed" | "detected" | "approximate";

export type Asking =
  | { kind: "idle" }
  /** `slow`: still waiting after a while; worth saying so. */
  | { kind: "asking"; slow: boolean }
  | { kind: "located"; located: Located }
  /** A position, but too rough to name a city. */
  | { kind: "rough"; located: Located }
  /** Position known, but the outlines couldn't be loaded (offline before they were kept). */
  | { kind: "unplaced" }
  | { kind: "denied" }
  | { kind: "unavailable" }
  | { kind: "timeout" }
  | { kind: "unsupported" };

export interface PlaceState {
  code: string | undefined;
  source: Source;
  /** For an approximate place: the neighbours it could also be. */
  others: string[];
  /** The city is known, the barangay isn't: the barangays the fix is on the edge of, to pick from. */
  between: string[];
}

const NOWHERE: PlaceState = { code: undefined, source: "default", others: [], between: [] };

/** A fix, and when the device took it. */
export interface TimedFix extends Fix {
  at: number;
}

function fromLocated(located: Located): PlaceState {
  if (located.kind === "city") return { code: located.code, source: located.sure ? "detected" : "approximate", others: located.others, between: [] };
  if (located.kind === "region") return { code: located.code, source: "approximate", others: [], between: [] };
  return NOWHERE;
}

function fromResolution(r: Resolution): PlaceState {
  if (!r.code) return NOWHERE;
  return { code: r.code, source: r.sure ? "detected" : "approximate", others: r.others, between: r.between };
}

/** Whether the place on the page is the visitor's own choice, now or on an earlier visit. */
export function isOwn(place: PlaceState): boolean {
  return Boolean(place.code) && (place.source === "chosen" || place.source === "remembered" || place.source === "confirmed");
}

/**
 * Whether a place worked out from a position replaces the one on the page.
 * One the visitor chose isn't given up for less: not for a position that
 * couldn't be placed, nor for the city, province or region it is in anyway
 * (unless the position is between barangays, and theirs isn't one of them).
 */
export function outranks(found: PlaceState, current: PlaceState, rough: boolean): boolean {
  if (!isOwn(current)) return true;
  if (!found.code || rough) return false;
  if (found.code === current.code || !chain(current.code).some((p) => p.code === found.code)) return true;
  return found.between.length > 0 && !found.between.includes(current.code!);
}

/** The place on the page once a position has been worked out: the found one, or their own, marked as agreeing with it when it does. */
export function settled(found: PlaceState, current: PlaceState, rough: boolean): PlaceState {
  if (outranks(found, current, rough)) return found;
  const agrees = !rough && found.code !== undefined && chain(current.code).some((p) => p.code === found.code);
  return { ...current, source: agrees ? "confirmed" : current.source === "confirmed" ? "chosen" : current.source };
}

const SLOW_AFTER = 8_000;

export function usePlace() {
  const [prefs, setPrefs] = useSosPrefs();
  const [state, setState] = useState<PlaceState>(NOWHERE);
  const [asking, setAsking] = useState<Asking>({ kind: "idle" });
  const [fix, setFix] = useState<TimedFix | null>(null);
  const touched = useRef(false);
  const attempt = useRef(0);

  // a place chosen on an earlier visit, once the page is live (prerendering is always nationwide)
  useEffect(() => {
    if (touched.current) return;
    if (prefs.learned) learn(prefs.learned);
    if (prefs.place) setState({ code: prefs.place, source: "remembered", others: [], between: [] });
  }, [prefs.place, prefs.learned]);

  const choose = useCallback(
    (code: string | undefined) => {
      // Manual choices supersede pending permission prompts and boundary lookups.
      touched.current = true;
      attempt.current++;
      const place = code && code !== PH ? code : undefined;
      // picking one of the places their position could be in says which it is, and keeps the position
      const offered = fix !== null && place !== undefined && (state.others.includes(place) || state.between.includes(place));
      if (!offered) setFix(null);
      setAsking({ kind: "idle" });
      setState({ code: place, source: offered ? "confirmed" : place ? "chosen" : "default", others: [], between: [] });
      const learned = place ? learnedChain(place) : [];
      setPrefs(() => (learned.length ? { place, learned } : { place }));
    },
    [setPrefs, state, fix],
  );

  const locateMe = useCallback(() => {
    touched.current = true;
    if (typeof navigator === "undefined" || !navigator.geolocation || !window.isSecureContext) {
      setAsking({ kind: "unsupported" });
      return;
    }
    // what is on the page stays until there is something better: refusing, or waiting, never costs someone the city they had
    const mine = ++attempt.current;
    setAsking({ kind: "asking", slow: false });
    const slow = window.setTimeout(() => {
      if (attempt.current === mine) setAsking((a) => (a.kind === "asking" ? { kind: "asking", slow: true } : a));
    }, SLOW_AFTER);
    try {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          window.clearTimeout(slow);
          if (attempt.current !== mine) return;
          const next: TimedFix = { lat: position.coords.latitude, lon: position.coords.longitude, accuracy: position.coords.accuracy, at: position.timestamp || Date.now() };
          setFix(next);
          try {
            const { CITY_SHAPES, REGION_SHAPES } = await import("./places/shapes");
            // cleared (or asked again) while the outlines loaded: the position is already dropped
            if (attempt.current !== mine) return;
            const located = locate(next, CITY_SHAPES, REGION_SHAPES);
            const rough = next.accuracy > CITY_LIMIT && located.kind !== "abroad";
            setAsking(rough ? { kind: "rough", located } : { kind: "located", located });
            // the city (or region) at once; the barangay or town once the finer outlines are here
            const own = (found: PlaceState) => setState((current) => settled(found, current, rough));
            own(fromLocated(located));
            if (rough) return;
            const resolved = await refine(next, located, loadAtlas);
            await teach([resolved.code, ...resolved.others, ...resolved.between].filter((c) => c !== undefined));
            if (attempt.current === mine && resolved.code) own(fromResolution(resolved));
          } catch {
            if (attempt.current === mine) setAsking((a) => (a.kind === "asking" ? { kind: "unplaced" } : a));
          }
        },
        (error) => {
          window.clearTimeout(slow);
          if (attempt.current !== mine) return;
          setAsking({ kind: error.code === error.PERMISSION_DENIED ? "denied" : error.code === error.TIMEOUT ? "timeout" : "unavailable" });
        },
        { enableHighAccuracy: true, timeout: 30_000, maximumAge: 30_000 },
      );
    } catch {
      window.clearTimeout(slow);
      setAsking({ kind: "unavailable" });
    }
  }, []);

  /** Drops the position (and a place worked out from it), keeping a chosen one. */
  const forgetFix = useCallback(() => {
    attempt.current++;
    setFix(null);
    setAsking({ kind: "idle" });
    setState((current) =>
      current.source === "detected" || current.source === "approximate"
        ? { code: prefs.place, source: prefs.place ? "remembered" : "default", others: [], between: [] }
        : { ...current, source: current.source === "confirmed" ? "chosen" : current.source },
    );
  }, [prefs.place]);

  return { place: state, asking, fix, choose, locateMe, forgetFix, prefs, setPrefs };
}
