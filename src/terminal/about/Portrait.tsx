import { useEffect, useMemo, useRef, useState } from "react";
import { PORTRAIT } from "../art/portrait";
import { MOOD_BIAS } from "./portrait-core";
import type { Engraving } from "./engraving";
import s from "./about.module.css";

export type Expression = keyof typeof MOOD_BIAS;

/**
 * The self-portrait. Before any script runs (and for anyone without one) it is
 * the photo as a small grid of characters, drawn in the HTML. Once the page is
 * alive the engraving (engraving.ts, a lazy chunk) takes over on a canvas and
 * comes up like a print, eyes first.
 */

const COLS = PORTRAIT[0].length;
const ROWS = PORTRAIT.length;
const SKIN_DARK = "  .:-=+*#%";
const SKIN_LIGHT = "##*+=-:.  ";
const isHair = (cell: string) => cell >= "a" && cell <= "j";
const levelOf = (cell: string) => (cell === "*" ? 9 : isHair(cell) ? cell.charCodeAt(0) - 97 : Number(cell));

/** The photo as characters. Deterministic, so the server and the browser agree. */
function still(light: boolean): string {
  const lines: string[] = [];
  for (let y = 0; y < ROWS; y++) {
    let line = "";
    for (let x = 0; x < COLS; x++) {
      const cell = PORTRAIT[y][x];
      if (cell === " ") {
        line += " ";
        continue;
      }
      const level = levelOf(cell);
      if (light) line += cell === "*" ? " " : SKIN_LIGHT[9 - (isHair(cell) ? 9 - level : level)];
      else line += isHair(cell) ? ((x + y * 3) % 7 === 0 ? "|" : (x + y) % 3 === 0 ? "/" : " ") : SKIN_DARK[level];
    }
    lines.push(line);
  }
  return lines.join("\n");
}

export default function Portrait({ expression = "neutral" }: { expression?: Expression }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engraving | null>(null);
  const [live, setLive] = useState(false);
  const latest = useRef(expression);
  latest.current = expression;

  useEffect(() => {
    let dead = false;
    (async () => {
      if (!root.current || !canvas.current || typeof ResizeObserver === "undefined" || typeof IntersectionObserver === "undefined") return;
      try {
        const { Engraving, loadMap } = await import("./engraving");
        const map = await loadMap();
        if (dead || !root.current || !canvas.current) return;
        const art = new Engraving(root.current, canvas.current, map);
        art.setBias(MOOD_BIAS[latest.current]);
        engine.current = art;
        setLive(true);
      } catch {
        // the characters stay: that is what the fallback is for
        setLive(false);
      }
    })();
    return () => {
      dead = true;
      engine.current?.destroy();
      engine.current = null;
    };
  }, []);

  useEffect(() => engine.current?.setBias(MOOD_BIAS[expression]), [expression]);

  const dark = useMemo(() => still(false), []);
  const light = useMemo(() => still(true), []);

  return (
    <div
      ref={root}
      className={s.stage}
      role="img"
      aria-label="A portrait of Alvin in dots: dark hair, heavy brows, and dark eyes looking straight at you."
      data-live={live || undefined}
    >
      <div className={s.still} aria-hidden="true">
        <pre className={s.onDark}>{dark}</pre>
        <pre className={s.onLight}>{light}</pre>
      </div>
      <canvas ref={canvas} className={s.canvas} aria-hidden="true" />
    </div>
  );
}
