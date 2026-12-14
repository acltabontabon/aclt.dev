import { useCallback, useEffect, useRef, useState } from "react";
import { useStored } from "../lib/storage";
import { CITY_LIMIT, locate, type Fix, type Located } from "./places/locate";
import { placeOf, PH } from "./places/places";

/**
 * Where the directory is looking, and where the visitor is: nationwide until
 * they say otherwise, by choosing a place or by letting the device locate them.
 *
 * Stored on this device (act.sos): the place they chose. Never a position: a fix lives in memory for the message and is
 * gone with the page. The place is worked out here, from outlines bundled with
 * the page; no geocoding service is asked.
 */

export interface SosPrefs {
  place?: string;
}

export const SOS_KEY = "act.sos";

export function cleanPrefs(raw: unknown): SosPrefs | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { place } = raw as SosPrefs;
  return typeof place === "string" && placeOf(place) && place !== PH ? { place } : {};
}

export function useSosPrefs() {
  return useStored<SosPrefs>(SOS_KEY, {}, cleanPrefs);
}

/** How the directory came to be looking where it is. */
export type Source = "default" | "chosen" | "remembered" | "detected" | "approximate";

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
  /** For an approximate city: the neighbours it could also be. */
  others: string[];
}

/** A fix, and when the device took it. */
export interface TimedFix extends Fix {
  at: number;
}

function fromLocated(located: Located): PlaceState {
  if (located.kind === "city") return { code: located.code, source: located.sure ? "detected" : "approximate", others: located.others };
  if (located.kind === "region") return { code: located.code, source: "approximate", others: [] };
  return { code: undefined, source: "default", others: [] };
}

const SLOW_AFTER = 8_000;

export function usePlace() {
  const [prefs, setPrefs] = useSosPrefs();
  const [state, setState] = useState<PlaceState>({ code: undefined, source: "default", others: [] });
  const [asking, setAsking] = useState<Asking>({ kind: "idle" });
  const [fix, setFix] = useState<TimedFix | null>(null);
  const touched = useRef(false);
  const attempt = useRef(0);

  // a place chosen on an earlier visit, once the page is live (prerendering is always nationwide)
  useEffect(() => {
    if (touched.current) return;
    if (prefs.place) setState({ code: prefs.place, source: "remembered", others: [] });
  }, [prefs.place]);

  const choose = useCallback(
    (code: string | undefined) => {
      touched.current = true;
      const place = code && code !== PH ? code : undefined;
      setState({ code: place, source: place ? "chosen" : "default", others: [] });
      setPrefs((current) => ({ ...current, place }));
    },
    [setPrefs],
  );

  const locateMe = useCallback(() => {
    touched.current = true;
    if (typeof navigator === "undefined" || !navigator.geolocation || !window.isSecureContext) {
      setAsking({ kind: "unsupported" });
      return;
    }
    const mine = ++attempt.current;
    setAsking({ kind: "asking", slow: false });
    const slow = window.setTimeout(() => {
      if (attempt.current === mine) setAsking((a) => (a.kind === "asking" ? { kind: "asking", slow: true } : a));
    }, SLOW_AFTER);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        window.clearTimeout(slow);
        if (attempt.current !== mine) return;
        const next: TimedFix = { lat: position.coords.latitude, lon: position.coords.longitude, accuracy: position.coords.accuracy, at: position.timestamp || Date.now() };
        setFix(next);
        try {
          const { CITY_SHAPES, REGION_SHAPES } = await import("./places/shapes");
          const located = locate(next, CITY_SHAPES, REGION_SHAPES);
          const rough = next.accuracy > CITY_LIMIT && located.kind !== "abroad";
          setAsking(rough ? { kind: "rough", located } : { kind: "located", located });
          setState(fromLocated(located));
        } catch {
          setAsking({ kind: "unplaced" });
        }
      },
      (error) => {
        window.clearTimeout(slow);
        if (attempt.current !== mine) return;
        setAsking({ kind: error.code === error.PERMISSION_DENIED ? "denied" : error.code === error.TIMEOUT ? "timeout" : "unavailable" });
      },
      { enableHighAccuracy: true, timeout: 30_000, maximumAge: 30_000 },
    );
  }, []);

  /** Drops the position (and a place worked out from it), keeping a chosen one. */
  const forgetFix = useCallback(() => {
    attempt.current++;
    setFix(null);
    setAsking({ kind: "idle" });
    setState((current) => (current.source === "detected" || current.source === "approximate" ? { code: prefs.place, source: prefs.place ? "remembered" : "default", others: [] } : current));
  }, [prefs.place]);

  return { place: state, asking, fix, choose, locateMe, forgetFix, prefs, setPrefs };
}
