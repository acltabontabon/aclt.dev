import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Landscape, type LandInput } from "./ridge";
import f from "./focus.module.css";

// layout effects only mean something in the browser
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The canvas behind the words. React only hands it the scene; the drawing
 * loop lives in ridge.ts and never re-renders anything. The words laid over
 * it mark themselves `data-quiet`, and the land keeps below them.
 */
export function Picture({ input, children }: { input: LandInput | null; children?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const type = useRef<HTMLCanvasElement>(null);
  const land = useRef<Landscape | null>(null);

  useEffect(() => {
    // without these (very old browsers, test environments) the words stand on their own
    if (!root.current || !canvas.current || !type.current || typeof ResizeObserver === "undefined" || typeof IntersectionObserver === "undefined") return;
    const ctx = canvas.current.getContext("2d");
    const tctx = type.current.getContext("2d");
    if (!ctx || !tctx) return;
    const l = new Landscape(root.current, canvas.current, ctx, type.current, tctx);
    land.current = l;
    return () => {
      l.destroy();
      land.current = null;
    };
  }, []);

  useEffect(() => {
    if (input) land.current?.set(input);
  }, [input]);

  // the words may have moved: the land looks again
  useClientLayoutEffect(() => {
    land.current?.measure();
  });

  return (
    <div ref={root} className={f.scene}>
      <canvas ref={canvas} className={f.canvas} aria-hidden="true" />
      <canvas ref={type} className={f.canvas} aria-hidden="true" />
      {children}
    </div>
  );
}
