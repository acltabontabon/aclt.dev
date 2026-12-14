import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Copying, with a fallback for browsers (or embedded views) without the
 * Clipboard API, and an honest answer when neither works: the caller then
 * says so and leaves the text selectable for a manual copy.
 */
async function copy(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the old way
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export type CopyState = "idle" | "copied" | "failed";

/** A copy action and what became of it, which resets after a moment. */
export function useCopy(): [CopyState, (text: string, key?: string) => Promise<boolean>, string | null] {
  const [state, setState] = useState<CopyState>("idle");
  const [which, setWhich] = useState<string | null>(null);
  const timer = useRef(0);
  // an earlier copy's timer must not cut a later one's answer short
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const run = useCallback(async (text: string, key?: string) => {
    const ok = await copy(text);
    setState(ok ? "copied" : "failed");
    setWhich(key ?? null);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), ok ? 2000 : 5000);
    return ok;
  }, []);
  return [state, run, which];
}
