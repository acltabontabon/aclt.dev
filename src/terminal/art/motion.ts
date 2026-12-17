import { useEffect, useState } from "react";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Cycles through frames while `active`. Stays on the first frame otherwise. */
export function useFrames(count: number, ms: number, active: boolean): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active || count < 2 || prefersReducedMotion()) {
      setFrame(0);
      return;
    }
    // a hidden tab keeps its timers (slowed), but nobody is there to see a frame
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") setFrame((f) => (f + 1) % count);
    }, ms);
    return () => window.clearInterval(timer);
  }, [active, count, ms]);
  return frame;
}
