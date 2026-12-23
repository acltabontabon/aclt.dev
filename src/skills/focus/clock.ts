import { useEffect, useState } from "react";
import { remaining, settle, shortClock, spokenLeft, type Countdown, type HistoryEntry, type TimerState } from "./engine";
import { ambient, chime } from "./sound";
import { addHistory, loadPrefs, loadState, saveState, subscribe, tabName } from "./store";

/**
 * The focus timer's heartbeat, mounted once by the terminal so it keeps
 * going while the visitor runs other commands. It ticks once a second while
 * a timer runs and the tab is visible; when the tab comes back, the machine
 * wakes, or the end time passes, it settles what happened (see engine.ts).
 * It also owns the side effects of finishing, each exactly once per phase:
 * the history entry, the chosen chime, the notification, and the time in
 * the tab title. The landscape never decides anything here.
 */

const DONE: Record<string, string> = {
  focus: "Done. Rest your eyes for a while.",
  short: "The break is over. Whenever you're ready.",
  long: "The long break is over. The world is still there.",
};

function announce(fresh: readonly HistoryEntry[]): void {
  if (fresh.length === 0) return;
  const prefs = loadPrefs();
  const last = fresh[fresh.length - 1];
  chime(prefs.sound, last.phase !== "focus");
  if (prefs.notify && typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      // the tag keeps two open tabs from notifying twice
      new Notification("aclt.dev · focus", { body: DONE[last.phase], tag: last.id, silent: prefs.sound !== "off" });
    } catch {
      // some browsers only allow notifications from a service worker
    }
  }
}

/** Whether a session's sounds are this tab's to play. One from before tabs had names is anybody's. */
const mine = (state: TimerState | null) => !state?.tab || state.tab === tabName();

/** How long another tab leaves a finished phase to the one it was begun in, which can ring for it. */
const COURTESY = 1500;

/** True while a finished phase is being written down: the store's own change events mustn't settle it again. */
let settling = false;

/** Settles the stored timer against now, recording and announcing anything that finished. */
export function tickOnce(now = Date.now()): TimerState | null {
  const state = loadState();
  if (!state || settling) return state;
  const { state: next, finished } = settle(state, loadPrefs(), mine(state) ? now : now - COURTESY);
  if (finished.length === 0) return state;
  settling = true;
  let fresh: HistoryEntry[];
  try {
    // only entries no other tab had recorded yet are announced
    fresh = addHistory(finished, now);
    saveState(next);
  } finally {
    settling = false;
  }
  announce(fresh);
  return next;
}

const PREFIX = /^(?:(?:\d+:)?\d+:\d\d |\d+m )?(?:focus|break|paused) · /;

function setTitle(state: TimerState | null, now: number, countdown: Countdown) {
  const base = document.title.replace(PREFIX, "");
  if (!state) {
    if (base !== document.title) document.title = base;
    return;
  }
  const label = state.status === "paused" ? "paused" : state.phase === "focus" ? "focus" : "break";
  const time = shortClock(remaining(state, now), countdown);
  const title = `${time ? `${time} ` : ""}${label} · ${base}`;
  if (title !== document.title) document.title = title;
}

export interface FocusClock {
  state: TimerState | null;
  left: number;
  countdown: Countdown;
}

/**
 * Whether the status pill would look and sound exactly the same: what it shows
 * is the phase, whether it is paused, and the time at the precision the
 * countdown setting allows. `loadState()` returns a new object on every read, so
 * the state is compared by what it says, not by identity; this is what keeps
 * the terminal from rendering every second for a countdown that shows minutes
 * or nothing.
 */
export function sameFace(current: FocusClock | null, state: TimerState, left: number, countdown: Countdown): boolean {
  return (
    current !== null &&
    current.countdown === countdown &&
    current.state !== null &&
    current.state.id === state.id &&
    current.state.phase === state.phase &&
    current.state.status === state.status &&
    shortClock(current.left, countdown) === shortClock(left, countdown) &&
    spokenLeft(current.left, countdown) === spokenLeft(left, countdown)
  );
}

export function useFocusClock(): FocusClock | null {
  const [value, setValue] = useState<FocusClock | null>(null);

  useEffect(() => {
    let timer = 0;
    let wake = 0;
    const update = () => {
      const now = Date.now();
      const state = tickOnce(now);
      const { countdown } = loadPrefs();
      setValue((current) => {
        if (!state) return current === null ? current : null;
        const left = remaining(state, now);
        // the pill only changes with what it shows, so the rest of the terminal needn't render each second
        if (sameFace(current, state, left, countdown)) return current;
        return { state, left, countdown };
      });
      // in a background tab the title is all there is to see: it moves by the minute, about as often as a browser lets it
      const hidden = document.visibilityState === "hidden";
      setTitle(state, now, hidden && countdown === "seconds" ? "minutes" : countdown);
      const prefs = loadPrefs();
      ambient.follow(state?.status === "running" && mine(state), state?.phase ?? null, prefs.ambient, prefs.volume);
      window.clearInterval(timer);
      window.clearTimeout(wake);
      if (state?.status === "running") {
        if (!hidden) timer = window.setInterval(update, 1000);
        const left = Math.max(0, state.endsAt - now) + (mine(state) ? 0 : COURTESY);
        wake = window.setTimeout(update, (hidden ? Math.min(left, left % 60_000 || 60_000) : left) + 50);
      }
    };
    update();
    const unsubscribe = subscribe(update);
    document.addEventListener("visibilitychange", update);
    // a machine waking from sleep may not change visibility, but it does refocus and come back online
    window.addEventListener("focus", update);
    window.addEventListener("online", update);
    window.addEventListener("pageshow", update);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("online", update);
      window.removeEventListener("pageshow", update);
      window.clearInterval(timer);
      window.clearTimeout(wake);
      setTitle(null, Date.now(), "seconds");
    };
  }, []);

  return value;
}
