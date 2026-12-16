import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { removeStored, STORED_CHANGE } from "../../lib/storage";
import { label } from "../../sos/places/places";
import { nearestDestination, type Destination } from "./climate";
import { CACHE_KEY, FRESH_MS, keyOf, STALE_MS, loadForecast, readCache, rounded, type Failure, type Forecast, type Point } from "./forecast";

/**
 * The forecast for where someone is disappearing to, fetched only when it is
 * needed, and their position, only when they ask for it.
 */

export type ForecastState = { status: "idle" } | { status: "loading" } | { status: "ready"; forecast: Forecast; stale: boolean; failure?: Failure } | { status: "failed"; failure: Failure };

/** A fresh copy already on this device, read at once (no network, no waiting): public destinations only. */
function freshCopy(key: string, publicDestination: boolean): Forecast | null {
  if (!key || !publicDestination || typeof window === "undefined") return null;
  try {
    const now = Date.now();
    return readCache(window.localStorage).find((e) => e.key === key && e.at <= now && now - e.at < FRESH_MS) ?? null;
  } catch {
    return null;
  }
}

/**
 * One request per point; a newer point cancels the older request and its
 * answer is ignored even if it arrives. Never blocks the plan: the page is
 * whole without it. A fresh copy on this device is there from the first
 * render, so a plan can be made with it; `refresh` asks again (the cache
 * answers while it is fresh, so a refresh costs nothing until it isn't).
 */
export function useForecast(point: Point | null, needed: boolean, publicDestination: boolean, refresh = 0): ForecastState {
  const [state, setState] = useState<ForecastState>({ status: "idle" });
  const key = point && needed ? keyOf(point) : "";
  const cached = useMemo(() => freshCopy(key, publicDestination), [key, publicDestination]);
  useEffect(() => {
    // The old cache didn't distinguish public destinations from personal locations.
    try {
      const raw = window.localStorage.getItem(CACHE_KEY);
      if (raw && (raw.length > 65_536 || JSON.parse(raw)?.version !== 2)) removeStored(CACHE_KEY);
    } catch {
      // Storage can be unavailable even when the network works.
    }
  }, []);
  useEffect(() => {
    if (!point || !key) {
      setState({ status: "idle" });
      return;
    }
    const controller = new AbortController();
    let storage: Storage | undefined;
    try {
      if (publicDestination) storage = window.localStorage;
    } catch {
      // Still fetch a forecast, without a persistent cache.
    }
    setState((current) => (current.status === "ready" && current.forecast.key === key ? current : { status: "loading" }));
    loadForecast(point, Date.now(), { fetch: window.fetch.bind(window), storage }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (storage && result.forecast) window.dispatchEvent(new Event(STORED_CHANGE));
        setState((current) =>
          result.forecast
            ? { status: "ready", forecast: result.forecast, stale: result.stale, failure: result.failure }
            : // a refresh that fails keeps the copy already shown, labelled stale, for as long as a stale copy may be shown at all
              current.status === "ready" && current.forecast.key === key && Date.now() - current.forecast.at < STALE_MS
              ? { ...current, stale: true, failure: result.failure }
              : { status: "failed", failure: result.failure },
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "failed", failure: "offline" });
      });
    return () => controller.abort();
    // The rounded point is compared by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, publicDestination, refresh]);
  if (!key) return { status: "idle" };
  if (state.status === "ready" && state.forecast.key === key) return state;
  if (cached) return { status: "ready", forecast: cached, stale: false };
  if (state.status === "ready") return { status: "loading" };
  return state;
}

export type HereState =
  | { status: "idle" }
  | { status: "asking" }
  /** `point` is rounded to about 11 km before anything uses it. */
  | { status: "found"; point: Point; near?: Destination; place: string }
  | { status: "denied" | "unavailable" | "timeout" | "unsupported" | "abroad" };

/**
 * The visitor's position, only on their request: coarse (no high accuracy),
 * rounded to one decimal at once, named from the outlines bundled for /sos
 * (no geocoding service), kept in memory only and gone with the page.
 */
export function useHere(): [HereState, () => void, () => void] {
  const [state, setState] = useState<HereState>({ status: "idle" });
  const attempt = useRef(0);
  const ask = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState({ status: "unsupported" });
      return;
    }
    const mine = ++attempt.current;
    setState({ status: "asking" });
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (attempt.current !== mine) return;
        const point = rounded({ lat: position.coords.latitude, lon: position.coords.longitude }, 1);
        let place = "near you";
        try {
          const [{ locate }, { CITY_SHAPES, REGION_SHAPES }] = await Promise.all([import("../../sos/places/locate"), import("../../sos/places/shapes")]);
          const located = locate({ ...point, accuracy: 11_000 }, CITY_SHAPES, REGION_SHAPES);
          if (attempt.current !== mine) return;
          if (located.kind === "abroad") {
            setState({ status: "abroad" });
            return;
          }
          if (located.kind === "city" || located.kind === "region") place = label(located.code);
        } catch {
          // the outlines couldn't load: the point is still enough for a forecast
        }
        if (attempt.current !== mine) return;
        setState({ status: "found", point, near: nearestDestination(point), place });
      },
      (error) => {
        if (attempt.current !== mine) return;
        setState({ status: error.code === error.PERMISSION_DENIED ? "denied" : error.code === error.TIMEOUT ? "timeout" : "unavailable" });
      },
      { enableHighAccuracy: false, maximumAge: 600_000, timeout: 15_000 },
    );
  }, []);
  const forget = useCallback(() => {
    attempt.current++;
    setState({ status: "idle" });
  }, []);
  return [state, ask, forget];
}
