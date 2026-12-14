import { memo, useEffect, useRef, type ReactNode, type RefObject } from "react";
import type { DayMark } from "./cycle";
import { Sea } from "./sea";
import c from "./payday.module.css";

/**
 * The canvas behind the countdown. React only hands it the cycle; the
 * drawing loop lives in sea.ts and never re-renders anything.
 */
export const Seascape = memo(function Seascape({
  prevAt,
  nextAt,
  paydayEnd,
  firstDay,
  length,
  marks,
  quiet,
  onPoint,
  children,
}: {
  prevAt: number;
  nextAt: number;
  paydayEnd: number;
  firstDay: number;
  length: number;
  marks: DayMark[];
  /** The countdown laid over the sky, which the stars and the arc keep clear of. */
  quiet: RefObject<HTMLElement | null>;
  onPoint: (day: number | null) => void;
  children?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sea = useRef<Sea | null>(null);
  const point = useRef(onPoint);
  point.current = onPoint;

  useEffect(() => {
    // without these (very old browsers, test environments) the countdown stands on its own
    if (!root.current || !canvas.current || typeof ResizeObserver === "undefined" || typeof IntersectionObserver === "undefined") return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    const s = new Sea(root.current, canvas.current, ctx, () => quiet.current, (day) => point.current(day));
    sea.current = s;
    return () => {
      s.destroy();
      sea.current = null;
    };
  }, [quiet]);

  const marksKey = marks.join();
  useEffect(() => {
    sea.current?.set({ prevAt, nextAt, paydayEnd, firstDay, length, marks, seed: firstDay });
    // marks are compared by value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prevAt, nextAt, paydayEnd, firstDay, length, marksKey]);

  return (
    <div ref={root} className={c.scene}>
      <canvas ref={canvas} className={c.canvas} aria-hidden="true" />
      {children}
    </div>
  );
});
