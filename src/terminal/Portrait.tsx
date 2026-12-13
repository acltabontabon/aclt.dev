import { useEffect, useMemo, useRef, useState } from "react";
import { prefersReducedMotion } from "./art/motion";
import { PORTRAIT } from "./art/portrait";
import s from "./terminal.module.css";

export type Expression = "neutral" | "brow" | "squint" | "wide";

/**
 * The welcome portrait: the profile photo as characters (see
 * scripts/portrait.mjs). The photo is a tight crop of hair, brows and eyes,
 * so he peeks over whatever sits beneath him.
 *
 * Each cell is a luminance digit. Two layers are drawn from them: the skin,
 * as a glyph ramp, and the hair, as a faint texture so its outline survives
 * on a black background. A light theme gets the reverse mapping.
 *
 * Eye and brow regions are in grid coordinates, tuned against the generated
 * grid. Re-check them if the portrait is regenerated at a different size.
 */
const EYES = [
  { top: 30, bottom: 33, left: 9, right: 30, lid: 32 },
  { top: 29, bottom: 32, left: 43, right: 64, lid: 31 },
];
const BROWS = [
  { top: 24, bottom: 27, left: 8, right: 33 },
  { top: 24, bottom: 27, left: 40, right: 66 },
];
const SKIN = "6";

// Dark themes: bright skin becomes dense glyphs, hair a faint grain.
const SKIN_DARK = "  .:-=+*#%";
const HAIR_DARK = ["/", "|"];
// Paper: the photograph the right way round, dark hair as the dense part.
const SKIN_LIGHT = "##*+=-:.  ";

type Grid = string[][];

function withBlink(grid: Grid, amount: "full" | "half") {
  for (const eye of EYES) {
    for (let y = eye.top; y <= eye.bottom; y++) {
      for (let x = eye.left; x <= eye.right; x++) {
        if (grid[y]?.[x] === undefined || grid[y][x] === " ") continue;
        if (amount === "half" && y >= eye.lid) continue;
        grid[y][x] = y === eye.lid && x > eye.left + 2 && x < eye.right - 2 ? "1" : SKIN;
      }
    }
  }
}

/** Slides everything inside the eye boxes sideways: a glance. */
function withGlance(grid: Grid, dx: number) {
  if (dx === 0) return;
  for (const eye of EYES) {
    for (let y = eye.top; y <= eye.bottom; y++) {
      const row = grid[y];
      if (!row) continue;
      const slice = row.slice(eye.left, eye.right + 1);
      for (let i = 0; i < slice.length; i++) {
        const from = i - dx;
        row[eye.left + i] = from >= 0 && from < slice.length ? slice[from] : SKIN;
      }
    }
  }
}

/** Lifts one brow (or both) by a row. */
function withBrow(grid: Grid, which: number[]) {
  for (const index of which) {
    const brow = BROWS[index];
    for (let y = brow.top - 1; y < brow.bottom; y++) {
      for (let x = brow.left; x <= brow.right; x++) {
        if (grid[y]?.[x] === undefined || grid[y + 1]?.[x] === undefined) continue;
        grid[y][x] = grid[y + 1][x];
      }
    }
  }
}

/**
 * Headphones, drawn as their own layer: a band hugging the outline of the
 * hair and a cup on each side of the face. Used by the focus timer.
 */
function headphones(): string {
  const rows = PORTRAIT.length;
  const cols = PORTRAIT[0].length;
  const out: string[][] = Array.from({ length: rows }, () => Array(cols).fill(" "));
  const put = (y: number, x: number, ch: string) => {
    if (y >= 0 && y < rows && x >= 0 && x < cols) out[y][x] = ch;
  };
  for (let y = 0; y <= 13; y++) {
    const row = PORTRAIT[y];
    const first = row.search(/\S/);
    const last = row.length - 1 - [...row].reverse().join("").search(/\S/);
    if (first < 0) continue;
    if (y === 0) for (let x = first + 2; x <= last - 2; x++) put(0, x, "▄");
    put(y, first, "█");
    put(y, first + 1, y === 0 ? "▄" : "▐");
    put(y, last, "█");
    put(y, last - 1, y === 0 ? "▄" : "▌");
  }
  for (const [left, right] of [
    [0, 4],
    [cols - 5, cols - 1],
  ]) {
    for (let x = left; x <= right; x++) {
      put(14, x, "▄");
      for (let y = 15; y <= 26; y++) put(y, x, "█");
      put(27, x, "▀");
    }
  }
  return out.map((row) => row.join("")).join("\n");
}

function render(grid: Grid, light: boolean, shimmer: number): { skin: string; hair: string } {
  const skin: string[] = [];
  const hair: string[] = [];
  grid.forEach((row, y) => {
    let a = "";
    let b = "";
    row.forEach((cell, x) => {
      if (cell === " ") {
        a += " ";
        b += " ";
        return;
      }
      let level = Number(cell);
      // a slow drift through the grid: a handful of cells step one shade
      if (shimmer && (x * 31 + y * 17 + shimmer * 7) % 97 === 0) level = Math.min(9, Math.max(2, level + 1));
      if (light) {
        a += SKIN_LIGHT[level];
        b += " ";
      } else if (level <= 1) {
        a += " ";
        b += HAIR_DARK[(x + y * 3) % 7 === 0 ? 1 : 0];
      } else {
        a += SKIN_DARK[level];
        b += " ";
      }
    });
    skin.push(a);
    hair.push(b);
  });
  return { skin: skin.join("\n"), hair: hair.join("\n") };
}

export default function Portrait({
  expression = "neutral",
  asleep = false,
  gear,
  className,
  label = "A portrait of Alvin in characters: dark hair, heavy brows and eyes, peeking over the edge of the terminal.",
}: {
  expression?: Expression;
  /** Eyes shut, no blinking: the focus timer's idle state. */
  asleep?: boolean;
  gear?: "headphones";
  className?: string;
  label?: string;
}) {
  const [blink, setBlink] = useState<"open" | "half" | "closed">("open");
  const [glance, setGlance] = useState(0);
  const [shimmer, setShimmer] = useState(0);
  const [idle, setIdle] = useState<Expression>("neutral");
  const ref = useRef<HTMLDivElement>(null);

  // Blinks, the occasional double blink, and once in a while a raised brow.
  useEffect(() => {
    if (prefersReducedMotion() || asleep) return;
    let timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
    const once = (at: number) => {
      later(() => setBlink("half"), at);
      later(() => setBlink("closed"), at + 55);
      later(() => setBlink("half"), at + 140);
      later(() => setBlink("open"), at + 195);
    };
    const loop = () => {
      timers = [];
      const roll = Math.random();
      once(0);
      if (roll < 0.2) once(330);
      if (roll > 0.9) {
        later(() => setIdle("brow"), 900);
        later(() => setIdle("neutral"), 2300);
      }
      later(loop, 2600 + Math.random() * 4200);
    };
    later(loop, 1800);
    const drift = window.setInterval(() => setShimmer((n) => (n % 96) + 1), 900);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearInterval(drift);
    };
  }, [asleep]);

  // The eyes follow the pointer, by one character at most.
  useEffect(() => {
    if (prefersReducedMotion() || !window.matchMedia("(pointer: fine)").matches) return;
    const onMove = (event: PointerEvent) => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const offset = (event.clientX - (box.left + box.width / 2)) / box.width;
      setGlance(offset > 0.6 ? 1 : offset < -0.6 ? -1 : 0);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const mood = expression !== "neutral" ? expression : idle;

  const layers = useMemo(() => {
    const grid: Grid = PORTRAIT.map((row) => [...row]);
    withGlance(grid, glance);
    if (mood === "brow") withBrow(grid, [1]);
    if (mood === "wide") withBrow(grid, [0, 1]);
    if (blink === "closed" || asleep) withBlink(grid, "full");
    else if (blink === "half" || mood === "squint") withBlink(grid, "half");
    return { dark: render(grid, false, shimmer), light: render(grid, true, shimmer) };
  }, [blink, glance, mood, shimmer, asleep]);
  const band = useMemo(() => (gear === "headphones" ? headphones() : ""), [gear]);

  return (
    <div
      ref={ref}
      className={[s.portrait, className].filter(Boolean).join(" ")}
      role="img"
      aria-label={label}
    >
      <pre className={`${s.portraitLayer} ${s.portraitHair} ${s.onDark}`} aria-hidden="true">
        {layers.dark.hair}
      </pre>
      <pre className={`${s.portraitLayer} ${s.portraitSkin} ${s.onDark}`} aria-hidden="true">
        {layers.dark.skin}
      </pre>
      <pre className={`${s.portraitLayer} ${s.portraitSkin} ${s.onLight}`} aria-hidden="true">
        {layers.light.skin}
      </pre>
      {band && (
        <pre className={`${s.portraitLayer} ${s.portraitGear}`} aria-hidden="true">
          {band}
        </pre>
      )}
    </div>
  );
}
