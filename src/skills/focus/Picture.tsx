import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Horizon, type LandInput } from "./horizon";
import f from "./focus.module.css";

// layout effects only mean something in the browser
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The canvas behind the words. React only hands it the scene; the drawing
 * loop lives in horizon.ts and never re-renders anything. The words laid
 * over it mark themselves `data-quiet`, and the land keeps below them.
 */
export function Picture({ input, children }: { input: LandInput | null; children?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<Horizon | null>(null);

  useEffect(() => {
    // without these (very old browsers, test environments) the words stand on their own
    if (!root.current || !canvas.current || typeof ResizeObserver === "undefined" || typeof IntersectionObserver === "undefined") return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    const h = new Horizon(root.current, canvas.current, ctx);
    view.current = h;
    return () => {
      h.destroy();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    if (input) view.current?.set(input);
  }, [input]);

  // the words may have moved: the view looks again
  useClientLayoutEffect(() => {
    view.current?.measure();
  });

  return (
    <div ref={root} className={f.scene}>
      <canvas ref={canvas} className={f.canvas} aria-hidden="true" />
      {children}
    </div>
  );
}
