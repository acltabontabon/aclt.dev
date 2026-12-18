// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { DEFAULT_PREFS } from "./engine";
import { loadParked, loadPrefs, PARKED_LENGTH, PARKED_MAX, saveParked } from "./store";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it("plays music, softly, and ends with a singing bowl for someone new", () => {
  expect(loadPrefs()).toMatchObject({ ambient: "music", volume: 0.35, sound: "bowl" });
});

it("keeps a chosen sound and volume, and drops ones it doesn't know", () => {
  localStorage.setItem("act.focus.prefs", JSON.stringify({ ...DEFAULT_PREFS, ambient: "stream", volume: 0.9 }));
  expect(loadPrefs()).toMatchObject({ ambient: "stream", volume: 0.9 });
  localStorage.setItem("act.focus.prefs", JSON.stringify({ ...DEFAULT_PREFS, ambient: "whale song", volume: 7 }));
  expect(loadPrefs()).toMatchObject({ ambient: "music", volume: 0.35 });
});

it("reads settings saved before there was a sound, without turning anything off", () => {
  localStorage.setItem("act.focus.prefs", JSON.stringify({ focus: 50, short: 10, long: 20, longEvery: 3, auto: false, sound: "off", notify: false, countdown: "minutes" }));
  // a chime someone switched off stays off; the ambient sound is new and starts at its default
  expect(loadPrefs()).toMatchObject({ focus: 50, sound: "off", ambient: "music" });
});

it("parks thoughts for this tab only, bounded, and lets them go", () => {
  saveParked(["reply to the thread", "x".repeat(400)]);
  expect(loadParked()).toEqual(["reply to the thread", "x".repeat(PARKED_LENGTH)]);
  expect(localStorage.length).toBe(0);
  saveParked(Array.from({ length: 50 }, (_, i) => `thought ${i}`));
  expect(loadParked()).toHaveLength(PARKED_MAX);
  saveParked([]);
  expect(sessionStorage.getItem("act.focus.parked")).toBeNull();
  expect(loadParked()).toEqual([]);
});

it("survives something that isn't a list", () => {
  sessionStorage.setItem("act.focus.parked", "{not json");
  expect(loadParked()).toEqual([]);
  sessionStorage.setItem("act.focus.parked", JSON.stringify({ a: 1 }));
  expect(loadParked()).toEqual([]);
});
