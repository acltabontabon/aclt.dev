// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanWeather } from "./choice";
import { useHere, type HereState } from "./useWeather";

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
