import { useEffect, useRef, useState } from "react";

/** The width of an element, followed as it changes. */
export function useWidth<T extends HTMLElement>(fallback = 960) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  const [ch, setCh] = useState(7.5);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const probe = document.createElement("span");
    probe.textContent = "0000000000";
    probe.style.cssText = "position:absolute;visibility:hidden;font:inherit;font-size:var(--fs-s);white-space:pre";
    el.appendChild(probe);
    setCh(probe.getBoundingClientRect().width / 10 || 7.5);
    probe.remove();
    setWidth(Math.max(200, Math.round(el.getBoundingClientRect().width)));
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(200, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width, ch };
}
