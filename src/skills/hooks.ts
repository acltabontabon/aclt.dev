import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

/** False during prerendering and the first render; true once in the browser. */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

/** Whether the tab is visible: decoration pauses when nobody is looking. */
export function useVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

/** The current time, ticking every `ms` while visible. Null until mounted, so prerendering never bakes in a time. */
export function useNow(ms = 1000, active = true): number | null {
  const [now, setNow] = useState<number | null>(null);
  const visible = useVisible();
  useEffect(() => {
    setNow(Date.now());
    if (!active || !visible) return;
    const timer = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(timer);
  }, [ms, active, visible]);
  return now;
}

/**
 * Whether a media query matches, kept current. False while prerendering and
 * hydrating, so the first render is always the prerendered one: for a layout
 * CSS can't do alone, such as what comes first in the document.
 */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia?.(query);
      media?.addEventListener("change", changed);
      return () => media?.removeEventListener("change", changed);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  );
}

export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Saves text or a blob as a file. Nothing leaves the browser. */
export function download(filename: string, content: string | Blob, type = "text/plain;charset=utf-8"): void {
  const blob = typeof content === "string" ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}


/**
 * A number that counts to its new value instead of jumping. The first render
 * is the value itself, so prerendering and hydration agree; only later
 * changes animate, and not at all under reduced motion.
 */
export function useTween(value: number, ms = 420): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || reducedMotion()) {
      from.current = value;
      setShown(value);
      return;
    }
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(start + (value - start) * eased);
      from.current = current;
      setShown(current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}

/** useLayoutEffect in the browser, useEffect while prerendering (where layout effects can't run and React says so). */
export const useLayoutEffectInBrowser = typeof window === "undefined" ? useEffect : useLayoutEffect;
