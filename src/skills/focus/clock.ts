import { useEffect, useState } from "react";
import { clock, remaining, settle, type HistoryEntry, type TimerState } from "./engine";
import { addHistory, loadPrefs, loadState, saveState, subscribe } from "./store";

/**
 * The focus timer's heartbeat, mounted once by the terminal so it keeps
 * going while the visitor runs other commands. It ticks once a second while
 * a timer runs and the tab is visible; when the tab comes back, or when the
 * end time passes, it settles what happened (see engine.ts). It also owns the
 * side effects of finishing: the history entry, the optional chime and
 * notification, and the countdown in the tab title.
 */

const DONE: Record<string, string> = {
  focus: "Focus session complete. Productivity detected. Investigating root cause.",
  short: "Break over. The codebase missed you. It did not.",
  long: "Long break over. Civilization resumes.",
};

/** A soft two-note chime. Only ever played after the visitor turned sound on. */
export function chime(): void {
  try {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    const audio = new Context();
    [659.25, 987.77].forEach((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const at = audio.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.12, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + 1);
    });
    window.setTimeout(() => void audio.close(), 1600);
  } catch {
    // no audio: the timer is still right
  }
}

function announce(fresh: readonly HistoryEntry[]): void {
  if (fresh.length === 0) return;
  const prefs = loadPrefs();
  const last = fresh[fresh.length - 1];
  if (prefs.sound) chime();
  if (prefs.notify && typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      // the tag keeps two open tabs from notifying twice
      new Notification("act. · Productivity, Allegedly", { body: DONE[last.phase], tag: last.id, silent: !prefs.sound });
    } catch {
      // some browsers only allow notifications from a service worker
    }
  }
}

/** Settles the stored timer against now, recording and announcing anything that finished. */
export function tickOnce(now = Date.now()): TimerState | null {
  const state = loadState();
  if (!state) return null;
  const { state: next, finished } = settle(state, loadPrefs(), now);
  if (finished.length === 0) return state;
  announce(addHistory(finished, now));
  saveState(next);
  return next;
}

const PREFIX = /^(?:\d+:)?\d+:\d\d (?:focus|break|paused) · /;

function setTitle(state: TimerState | null, now: number) {
  const base = document.title.replace(PREFIX, "");
  if (!state) {
    if (base !== document.title) document.title = base;
    return;
  }
  const label = state.status === "paused" ? "paused" : state.phase === "focus" ? "focus" : "break";
  document.title = `${clock(remaining(state, now))} ${label} · ${base}`;
}

export interface FocusClock {
  state: TimerState | null;
  left: number;
}

export function useFocusClock(): FocusClock | null {
  const [value, setValue] = useState<FocusClock | null>(null);

  useEffect(() => {
    let timer = 0;
    let wake = 0;
    const update = () => {
      const now = Date.now();
      const state = tickOnce(now);
      setValue(state ? { state, left: remaining(state, now) } : null);
      setTitle(state, now);
      window.clearInterval(timer);
      window.clearTimeout(wake);
      if (state?.status === "running") {
        if (document.visibilityState !== "hidden") timer = window.setInterval(update, 1000);
        // a background tab is throttled, but this still fires close to the end
        wake = window.setTimeout(update, Math.max(0, state.endsAt - now) + 50);
      }
    };
    update();
    const unsubscribe = subscribe(update);
    document.addEventListener("visibilitychange", update);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", update);
      window.clearInterval(timer);
      window.clearTimeout(wake);
      setTitle(null, Date.now());
    };
  }, []);

  return value;
}
