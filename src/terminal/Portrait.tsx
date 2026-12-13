import { useEffect, useMemo, useRef, useState } from "react";
import { prefersReducedMotion } from "./art/motion";
import { BROWS, EYES, PORTRAIT } from "./art/portrait";
import s from "./terminal.module.css";

export type Expression = "neutral" | "brow" | "squint" | "wide" | "drowsy";

/**
 * The welcome portrait: the profile photo as characters (see
 * scripts/portrait.mjs). The photo is a tight crop of hair, brows and eyes,
 * so he peeks over whatever sits beneath him.
 *
 * Each cell is a luminance level, marked as face, hair or a catchlight. Two
 * layers are drawn from them: the face, as a glyph ramp, and the hair, as a
 * faint grain so its outline survives on a black background. A light theme
 * gets the reverse mapping. Below the eyes the drawing thins out into loose
 * characters instead of stopping at a hard edge.
 *
 * Everything that changes over time (assembly, blinks, glances, the drift)
 * happens after mount: the server and the first client render draw the
 * finished portrait, so nothing differs at hydration.
 */

const ROWS = PORTRAIT.length;
const COLS = PORTRAIT[0].length;
/** Rows of loose characters drawn under the photo as it dissolves. */
const TRAIL = 3;
/** Where the dissolve starts: just under the lower eyelids. */
const FADE_FROM = Math.max(...EYES.map((eye) => eye.bottom)) - 1;

// Dark themes: bright skin becomes dense glyphs, hair a faint grain.
const SKIN_DARK = "  .:-=+*#%";
const HAIR_DARK = ["/", "|"];
// Paper: the photograph the right way round, dark hair as the dense part.
const SKIN_LIGHT = "##*+=-:.  ";
const SCRAMBLE = "/\\|-_=+*#%:;.,'`~^";

type Grid = string[][];

/** A stable pseudo-random number in [0, 1) for a cell: the same on server and client. */
function noise(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const isHair = (cell: string) => cell >= "a" && cell <= "j";
const levelOf = (cell: string) => (cell === "*" ? 9 : isHair(cell) ? cell.charCodeAt(0) - 97 : Number(cell));

/**
 * How much of a cell survives the dissolve, 0–1. Fades towards the bottom,
 * and towards the sides as it gets lower, so the edge is an arch, not a box.
 */
function presence(x: number, y: number): number {
  const below = y - FADE_FROM;
  const fall = below <= 0 ? 1 : Math.max(0, 1 - below / (ROWS - FADE_FROM + TRAIL));
  const lower = Math.max(0, (y - ROWS * 0.55) / (ROWS * 0.45));
  const edge = Math.min(x, COLS - 1 - x) / (COLS * 0.16);
  const side = lower === 0 ? 1 : Math.min(1, edge + (1 - lower));
  return fall * fall * Math.min(1, side * 1.1);
}

/** The skin just above an eye, used to close it. */
function lidTone(grid: Grid, eye: (typeof EYES)[number], x: number): string {
  const cell = grid[eye.top - 1]?.[x] ?? "6";
  return cell === " " || isHair(cell) ? "6" : String(Math.max(4, levelOf(cell)));
}

function withBlink(grid: Grid, amount: "full" | "half") {
  for (const eye of EYES) {
    const shut = amount === "full" ? eye.lid : eye.top + Math.ceil((eye.lid - eye.top) / 2);
    for (let y = eye.top; y <= Math.min(eye.bottom, eye.lid); y++) {
      for (let x = eye.left; x <= eye.right; x++) {
        if (grid[y]?.[x] === undefined || grid[y][x] === " ") continue;
        if (y < shut) grid[y][x] = lidTone(grid, eye, x);
        else if (y === shut && x > eye.left + 2 && x < eye.right - 2) grid[y][x] = "1";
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
        row[eye.left + i] = from >= 0 && from < slice.length ? slice[from] : slice[i];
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
        if (isHair(grid[y][x])) continue;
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
  const out: string[][] = Array.from({ length: ROWS + TRAIL }, () => Array(COLS).fill(" "));
  const put = (y: number, x: number, ch: string) => {
    if (y >= 0 && y < ROWS && x >= 0 && x < COLS) out[y][x] = ch;
  };
  const crown = Math.round(ROWS * 0.36);
  for (let y = 0; y <= crown; y++) {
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
  const top = crown + 1;
  const bottom = Math.round(ROWS * 0.74);
  for (const [left, right] of [
    [0, 4],
    [COLS - 5, COLS - 1],
  ]) {
    for (let x = left; x <= right; x++) {
      put(top, x, "▄");
      for (let y = top + 1; y < bottom; y++) put(y, x, "█");
      put(bottom, x, "▀");
    }
  }
  return out.map((row) => row.join("")).join("\n");
}

/** Per cell, when it settles during assembly (0–1): the eyes first, then outward. */
const ARRIVAL: number[][] = PORTRAIT.map((row, y) =>
  [...row].map((_, x) => {
    const eye = EYES.reduce((best, e) => {
      const cx = (e.left + e.right) / 2;
      const cy = (e.top + e.bottom) / 2;
      return Math.min(best, Math.hypot((x - cx) / COLS, ((y - cy) / ROWS) * 0.9));
    }, Infinity);
    return Math.min(0.78, eye * 0.9 + noise(x, y, 7) * 0.28);
  }),
);

function render(grid: Grid, light: boolean, shimmer: number, progress: number): { skin: string; hair: string } {
  const skin: string[] = [];
  const hair: string[] = [];
  const assembling = progress < 1;
  const rows = grid.length;
  for (let y = 0; y < rows + TRAIL; y++) {
    let a = "";
    let b = "";
    for (let x = 0; x < COLS; x++) {
      // the trail: loose characters falling away under the last row
      const cell = y < rows ? grid[y][x] : grid[rows - 1][x];
      if (cell === " ") {
        a += " ";
        b += " ";
        continue;
      }
      const keep = presence(x, y);
      const roll = noise(x, y);
      if (roll >= keep) {
        a += " ";
        b += " ";
        continue;
      }
      if (assembling) {
        const at = ARRIVAL[Math.min(y, rows - 1)][x];
        if (progress < at) {
          // not here yet: the odd stray character drifts through
          const stray = noise(x, y, Math.floor(progress * 40)) < 0.035;
          a += stray ? SCRAMBLE[Math.floor(roll * SCRAMBLE.length)] : " ";
          b += " ";
          continue;
        }
        if (progress < at + 0.14) {
          a += SCRAMBLE[Math.floor(noise(x, y, Math.floor(progress * 60)) * SCRAMBLE.length)];
          b += " ";
          continue;
        }
      }
      let level = levelOf(cell);
      // a slow drift through the grid: a handful of cells step one shade
      if (shimmer && !isHair(cell) && (x * 31 + y * 17 + shimmer * 7) % 97 === 0) level = Math.min(9, Math.max(2, level + 1));
      // ink: how much of a glyph this cell gets on this theme (bright skin on black, dark hair on paper)
      let ink = light ? 9 - level : level;
      if (keep < 1) {
        // what survives gets lighter on its way down, and below the photo only dust is left
        ink = Math.max(2, Math.round(ink * (0.45 + 0.55 * keep)));
        if (y >= rows) ink = Math.min(ink, 3);
      }
      if (light) {
        a += cell === "*" ? " " : SKIN_LIGHT[9 - ink];
        b += " ";
      } else if (cell === "*") {
        a += "*";
        b += " ";
      } else if (isHair(cell)) {
        a += " ";
        b += HAIR_DARK[(x + y * 3) % 7 === 0 ? 1 : 0];
      } else {
        a += SKIN_DARK[ink];
        b += " ";
      }
    }
    skin.push(a);
    hair.push(b);
  }
  return { skin: skin.join("\n"), hair: hair.join("\n") };
}

/**
 * On the first page load the prerendered portrait is hidden until it can
 * assemble (see .portrait[data-assemble] in the styles), and shown anyway after
 * this long. Later mounts always assemble; nothing was ever on screen.
 */
const ASSEMBLE_BEFORE = 2200;
let booted = false;
const ASSEMBLE_MS = 1500;

export default function Portrait({
  expression = "neutral",
  asleep = false,
  gear,
  assemble = false,
  idle = false,
  className,
  label = "A portrait of Alvin in characters: dark hair, heavy brows and eyes, peeking over the edge of the terminal.",
}: {
  expression?: Expression;
  /** Eyes shut, no blinking: the focus timer's idle state. */
  asleep?: boolean;
  gear?: "headphones";
  /** Draw itself from scattered characters when the page opens. */
  assemble?: boolean;
  /** Get drowsy, then nod off, when nobody has touched anything for a while. */
  idle?: boolean;
  className?: string;
  label?: string;
}) {
  const [blink, setBlink] = useState<"open" | "half" | "closed">("open");
  const [glance, setGlance] = useState(0);
  const [shimmer, setShimmer] = useState(0);
  const [random, setRandom] = useState<Expression>("neutral");
  const [progress, setProgress] = useState(1);
  const [live, setLive] = useState(false);
  const [dozing, setDozing] = useState<"awake" | "drowsy" | "asleep">("awake");
  const ref = useRef<HTMLDivElement>(null);
  const sleeping = asleep || dozing === "asleep";

  // Assemble once, if the page came alive quickly enough that he isn't showing yet.
  useEffect(() => {
    const late = !booted && performance.now() > ASSEMBLE_BEFORE;
    booted = true;
    if (!assemble || late || prefersReducedMotion()) {
      setLive(true);
      return;
    }
    let frame = 0;
    let last = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ASSEMBLE_MS);
      // about 30 frames a second is plenty for characters
      if (now - last > 30 || p === 1) {
        last = now;
        setProgress(1 - Math.pow(1 - p, 2.2) * (p < 1 ? 1 : 0));
      }
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    setProgress(0);
    setLive(true);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setProgress(1);
    };
  }, [assemble]);

  // Blinks, the occasional double blink, and once in a while a raised brow.
  useEffect(() => {
    if (prefersReducedMotion() || sleeping) return;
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
      if (roll > 0.92) {
        later(() => setRandom("brow"), 900);
        later(() => setRandom("neutral"), 2300);
      }
      later(loop, 2600 + Math.random() * 4600);
    };
    later(loop, assemble ? ASSEMBLE_MS + 600 : 1800);
    const drift = window.setInterval(() => setShimmer((n) => (n % 96) + 1), 1400);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearInterval(drift);
    };
  }, [sleeping, assemble]);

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

  // Left alone long enough, he gets drowsy, then nods off. Anything wakes him.
  useEffect(() => {
    if (!idle || prefersReducedMotion()) return;
    let timers: number[] = [];
    const arm = () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers = [window.setTimeout(() => setDozing("drowsy"), 75_000), window.setTimeout(() => setDozing("asleep"), 150_000)];
    };
    const wake = () => {
      setDozing((now) => {
        if (now !== "awake") {
          // caught napping
          setRandom("brow");
          window.setTimeout(() => setRandom("neutral"), 1400);
        }
        return "awake";
      });
      arm();
    };
    arm();
    const events = ["keydown", "pointerdown", "pointermove", "wheel", "touchstart"] as const;
    events.forEach((name) => window.addEventListener(name, wake, { passive: true }));
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      events.forEach((name) => window.removeEventListener(name, wake));
    };
  }, [idle]);

  const mood = expression !== "neutral" ? expression : random !== "neutral" ? random : dozing === "drowsy" ? "drowsy" : "neutral";

  const layers = useMemo(() => {
    const grid: Grid = PORTRAIT.map((row) => [...row]);
    withGlance(grid, sleeping ? 0 : glance);
    if (mood === "brow") withBrow(grid, [1]);
    if (mood === "wide") withBrow(grid, [0, 1]);
    if (blink === "closed" || sleeping) withBlink(grid, "full");
    else if (blink === "half" || mood === "squint" || mood === "drowsy") withBlink(grid, "half");
    return { dark: render(grid, false, shimmer, progress), light: render(grid, true, shimmer, progress) };
  }, [blink, glance, mood, shimmer, sleeping, progress]);
  const band = useMemo(() => (gear === "headphones" ? headphones() : ""), [gear]);

  return (
    <div
      ref={ref}
      className={[s.portrait, className].filter(Boolean).join(" ")}
      role="img"
      aria-label={label}
      data-assemble={assemble || undefined}
      data-live={live || undefined}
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
      {dozing === "asleep" && !asleep && (
        <span className={s.portraitZ} aria-hidden="true">
          z z Z
        </span>
      )}
    </div>
  );
}
