import { useRef, useState } from "react";
import { useLayoutEffectInBrowser } from "../hooks";

/** An element's width in pixels, kept current; a fixed guess until mounted, so the first render is deterministic. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  useLayoutEffectInBrowser(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => setWidth(el.clientWidth || 720));
    watch.observe(el);
    setWidth(el.clientWidth || 720);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}
