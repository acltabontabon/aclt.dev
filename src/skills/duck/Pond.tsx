import { forwardRef, memo, useEffect, useImperativeHandle, useRef, useState, type CSSProperties } from "react";
import { DUCK_TOP, pondGrid, type PondLayout } from "./scene";
import { PondArt, type PondLight } from "./water";
import type { Voice } from "./words";
import s from "./duck.module.css";

/**
 * The pond on the page: the canvas (water.ts draws it; React never redraws
 * it), the duck's words floating over its head, and a way to poke the duck
 * from the keyboard. The page talks to it through a handle, so typing a
 * letter never re-renders anything here.
 */

export interface PondHandle {
  typing: () => void;
  drop: (id: number) => void;
  wonder: (seconds?: number) => void;
}

interface Props {
  lights: PondLight[];
  ending: boolean;
  highlight: number | null;
  writing: boolean;
  seed: number;
  voice: Voice;
  onPoke: () => void;
  onSplash: () => void;
  onHover: (id: number | null) => void;
  onPick: (id: number) => void;
}

export const Pond = memo(
  forwardRef<PondHandle, Props>(function Pond({ lights, ending, highlight, writing, seed, voice, onPoke, onSplash, onHover, onPick }, ref) {
    const root = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const art = useRef<PondArt | null>(null);
    const [layout, setLayout] = useState<PondLayout | null>(null);
    const handlers = useRef({ onPoke, onSplash, onHover, onPick });
    handlers.current = { onPoke, onSplash, onHover, onPick };

    useEffect(() => {
      const el = root.current;
      if (!el || !canvas.current || typeof ResizeObserver === "undefined" || typeof IntersectionObserver === "undefined") return;
      const ctx = canvas.current.getContext("2d");
      if (!ctx) return;
      const a = new PondArt(el, canvas.current, ctx, {
        onPoke: () => handlers.current.onPoke(),
        onSplash: () => handlers.current.onSplash(),
        onHover: (id) => handlers.current.onHover(id),
        onPick: (id) => handlers.current.onPick(id),
      });
      art.current = a;
      const measure = new ResizeObserver(() => setLayout(pondGrid(el.clientWidth, el.clientHeight).layout));
      measure.observe(el);
      return () => {
        measure.disconnect();
        a.destroy();
        art.current = null;
      };
    }, []);

    useEffect(() => {
      art.current?.set({ lights, ending, highlight, writing, seed });
    }, [lights, ending, highlight, writing, seed]);

    useImperativeHandle(
      ref,
      () => ({
        typing: () => art.current?.typing(),
        drop: (id) => art.current?.drop(id),
        wonder: (seconds) => art.current?.wonder(seconds),
      }),
      [],
    );

    const place = layout
      ? ({
          "--duck-x": `${layout.duckX}px`,
          "--duck-top": `${layout.waterline - (DUCK_TOP / 100) * layout.duckLen}px`,
          "--duck-w": `${layout.duckLen * 1.1}px`,
          "--duck-h": `${(DUCK_TOP / 100) * layout.duckLen + 6}px`,
        } as CSSProperties)
      : undefined;

    return (
      <div ref={root} className={s.pond} style={place} data-ready={layout ? true : undefined}>
        <canvas ref={canvas} className={s.canvas} aria-hidden="true" />
        <p className={s.voice} aria-live="polite">
          {voice.text && (
            <span key={voice.key} className={s.said} data-hold={voice.hold || undefined}>
              {voice.text}
            </span>
          )}
        </p>
        {layout && (
          <button
            type="button"
            className={s.poke}
            aria-label="Poke the duck"
            onClick={() => {
              art.current?.poke();
              handlers.current.onPoke();
            }}
          />
        )}
      </div>
    );
  }),
);
