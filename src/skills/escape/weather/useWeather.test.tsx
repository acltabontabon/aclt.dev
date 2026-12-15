// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanWeather } from "./choice";
import { CACHE_KEY } from "./forecast";
import { useForecast, useHere, type HereState } from "./useWeather";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount() {
  const seen: { state?: HereState; ask?: () => void } = {};
  function Probe() {
    const [state, ask] = useHere();
    seen.state = state;
    seen.ask = ask;
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(createElement(Probe)));
  return { seen, root };
}

function geolocation(impl: (ok: PositionCallback, fail: PositionErrorCallback) => void) {
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: vi.fn(impl) } });
}

afterEach(() => {
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: undefined });
});

describe("the visitor's location", () => {
  it("is never asked for until they ask", () => {
    const get = vi.fn();
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: get } });
    const { seen } = mount();
    expect(seen.state).toEqual({ status: "idle" });
    expect(get).not.toHaveBeenCalled();
  });

  it("says so plainly when access is declined", () => {
    geolocation((_, fail) => fail({ code: 1, PERMISSION_DENIED: 1, TIMEOUT: 3, POSITION_UNAVAILABLE: 2, message: "denied" } as GeolocationPositionError));
    const { seen } = mount();
    act(() => seen.ask!());
    expect(seen.state).toEqual({ status: "denied" });
  });

  it("rounds the position to about 11 km and only lends a record that is close", async () => {
    geolocation((ok) => ok({ coords: { latitude: 16.4123, longitude: 120.5987, accuracy: 30 }, timestamp: 0 } as GeolocationPosition));
    const { seen } = mount();
    await act(async () => {
      seen.ask!();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(seen.state?.status).toBe("found");
    const found = seen.state as Extract<HereState, { status: "found" }>;
    expect(found.point).toEqual({ lat: 16.4, lon: 120.6 });
    expect(found.near?.id).toBe("baguio");
  });

  it("copes with a browser that has no geolocation", () => {
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: undefined });
    const { seen } = mount();
    act(() => seen.ask!());
    expect(seen.state).toEqual({ status: "unsupported" });
  });
});

describe("the stored weather choice", () => {
  it("keeps only a known place and preference, never coordinates", () => {
    expect(cleanWeather({ where: "baguio", activity: "mountain", lat: 16.4 })).toEqual({ where: "baguio", activity: "mountain" });
    expect(cleanWeather({ where: "atlantis", activity: "scuba" })).toEqual({ where: "none", activity: "none" });
    expect(cleanWeather("garbage")).toEqual({ where: "none", activity: "none" });
    expect(cleanWeather({ where: "here", activity: "bedrot" })).toEqual({ where: "here", activity: "bedrot" });
  });
});

describe("forecast storage", () => {
  function Probe({ personal }: { personal: boolean }) {
    const state = useForecast({ lat: 14.6, lon: 121 }, true, !personal);
    return <span>{state.status}</span>;
  }

  it.each(["personal", "destination", "blocked"])("handles %s forecasts without persisting a personal location", async (mode) => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const storage = window.localStorage;
    const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage")!;
    const fetcher = vi.fn(async () => Response.json({ daily: { time: ["2026-12-15"], precipitation_sum: [1] } }));
    vi.stubGlobal("fetch", fetcher);
    try {
      if (mode === "blocked") {
        Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("blocked", "SecurityError"); } });
      } else storage.setItem(CACHE_KEY, JSON.stringify({ entries: [{ key: "old personal point" }] }));
      await act(async () => root.render(<Probe personal={mode === "personal"} />));
      expect(host.textContent).toBe("ready");
      expect(fetcher).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^https:\/\/api\.open-meteo\.com\/v1\/forecast\?/),
        expect.objectContaining({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" }));
      if (mode === "destination") expect(storage.getItem(CACHE_KEY)).toContain("14.60,121.00");
      else expect(storage.getItem(CACHE_KEY)).toBeNull();
    } finally {
      act(() => root.unmount());
      vi.unstubAllGlobals();
      Object.defineProperty(window, "localStorage", descriptor);
      storage.clear();
    }
  });
});
