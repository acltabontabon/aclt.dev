import { useCallback, useEffect, useRef, useState } from "react";
import { label } from "../../sos/places/places";
import { nearestDestination, type Destination } from "./climate";
import { loadForecast, rounded, type Failure, type Forecast, type Point } from "./forecast";

/**
 * The forecast for where someone is disappearing to, fetched only when it is
 * needed, and their position, only when they ask for it.
 */

export type ForecastState = { status: "idle" } | { status: "loading" } | { status: "ready"; forecast: Forecast; stale: boolean; failure?: Failure } | { status: "failed"; failure: Failure };

/**
 * One request per point; a newer point cancels the older request and its
 * answer is ignored even if it arrives. Never blocks the plan: the page is
 * whole without it.
 */
export function useForecast(point: Point | null, needed: boolean): ForecastState {
  const [state, setState] = useState<ForecastState>({ status: "idle" });
  const key = point ? `${point.lat},${point.lon}` : "";
  useEffect(() => {
    if (!point || !needed) {
      setState({ status: "idle" });
      return;
    }
    const controller = new AbortController();
    let live = true;
    setState({ status: "loading" });
    loadForecast(point, Date.now(), { fetch: window.fetch.bind(window), storage: window.localStorage }, controller.signal)
      .then((result) => {
        if (!live) return;
        setState(result.forecast ? { status: "ready", forecast: result.forecast, stale: result.stale, failure: result.failure } : { status: "failed", failure: result.failure });
      })
      .catch(() => {
        if (live) setState({ status: "failed", failure: "offline" });
      });
    return () => {
      live = false;
      controller.abort();
    };
    // the point is compared by value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, needed]);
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
