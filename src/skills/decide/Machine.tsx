import { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MachineArt, type Run, type Seat } from "./apparatus";
import { CELL, fitName, LINE, type NameSet, type Phase } from "./scene";
import s from "./decide.module.css";

/**
 * The machine on the page: the canvas (apparatus.ts draws it; React never
 * redraws it), an engraved strip above and below it, and the verdict's words
 * over the plate. A single verdict's name is set by the canvas in dots; the
 * page holds its place with the same text, transparent, so it can still be
 * read aloud and selected.
 */

export interface MachineHandle {
  skip: () => void;
}

interface Props {
  seats: Seat[];
  ghost: boolean;
  run: Run | null;
  /** A single verdict's name, as it will be set: "RAMEN." */
  name: string | null;
  /** Words over the plate, once the verdict is in. */
  kicker: string | null;
  line: ReactNode;
  settled: boolean;
  sealed: boolean;
  highlight: number | null;
  head: ReactNode;
  foot: ReactNode;
  onHover: (id: number | null) => void;
  onPhase: (phase: Phase) => void;
  onSettle: (run: number) => void;
}

export const Machine = memo(
  forwardRef<MachineHandle, Props>(function Machine({ seats, ghost, run, name, kicker, line, settled, sealed, highlight, head, foot, onHover, onPhase, onSettle }, ref) {
    const plate = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const art = useRef<MachineArt | null>(null);
    const [size, setSize] = useState<{ w: number; h: number } | null>(null);
    const handlers = useRef({ onHover, onPhase, onSettle });
    handlers.current = { onHover, onPhase, onSettle };

    useEffect(() => {
      const el = plate.current;
      if (!el || !canvas.current || typeof ResizeObserver === "undefined" || typeof IntersectionObserver === "undefined") return;
      const ctx = canvas.current.getContext("2d");
      if (!ctx) return;
      const a = new MachineArt(el, canvas.current, ctx, {
        onHover: (id) => handlers.current.onHover(id),
        onPhase: (phase) => handlers.current.onPhase(phase),
        onSettle: (id) => handlers.current.onSettle(id),
      });
      art.current = a;
      const measure = new ResizeObserver(() => setSize({ w: Math.floor(el.clientWidth / CELL.w) * CELL.w, h: Math.floor(el.clientHeight / CELL.h) * CELL.h }));
      measure.observe(el);
      return () => {
        measure.disconnect();
        a.destroy();
        art.current = null;
      };
    }, []);

    const set: NameSet | null = useMemo(() => (name && size ? fitName(name, size.w * 0.9, size.h * 0.5, Math.min(210, size.h * 0.34)) : null), [name, size]);

    useEffect(() => {
      art.current?.set({ seats, ghost, run, name: set, highlight, sealed });
    }, [seats, ghost, run, set, highlight, sealed]);

    useImperativeHandle(ref, () => ({ skip: () => art.current?.skip() }), []);

    const nameHeight = set ? set.lines.length * set.size * LINE : 0;

    return (
      <figure className={s.machine} data-settled={settled || undefined} data-sealed={sealed || undefined}>
        <figcaption className={s.strip}>{head}</figcaption>
        <div ref={plate} className={s.plate} data-ready={size ? true : undefined}>
          <canvas ref={canvas} className={s.canvas} aria-hidden="true" />
          {settled && kicker && (
            <div className={s.verdict} style={{ "--name-h": `${nameHeight}px` } as CSSProperties}>
              <div className={s.nameBox}>
                <p className={s.kicker}>
                  <span className={s.cut}>{kicker}</span>
                </p>
                {name && set && (
                  <p className={s.name} data-plain={set.plain || undefined} style={{ fontSize: `${set.size}px` }}>
                    {set.lines.map((l, i) => (
                      <span key={i}>{l}</span>
                    ))}
                  </p>
                )}
                <p className={s.line}>
                  <span className={s.cut}>{line}</span>
                </p>
              </div>
            </div>
          )}
        </div>
        <div className={s.strip} data-foot>
          {foot}
        </div>
      </figure>
    );
  }),
);
