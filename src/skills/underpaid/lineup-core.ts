import { niceStep } from "./scale";

/**
 * My market's line-up, pure: everyone the source published stands against a
 * height chart marked in money, each as tall as their pay, and you stand among
 * them in your own place. Heights are linear from the floor, widths are all
 * the same, so a picture never makes a difference look bigger than it is.
 * Tested in underpaid.test.ts.
 */

export interface Suspect {
  id: string;
  value: number;
  /** The salary being compared. */
  you?: boolean;
  /** The benchmark the page compares with. */
  main?: boolean;
  /** Drawn as an outline of you: "you, at the average". */
  ghost?: boolean;
}

export interface Standing extends Suspect {
  /** Centre, in the picture's units. */
  x: number;
  /** Where the head ends. */
  top: number;
}

export interface Line {
  value: number;
  y: number;
}

export interface Lineup {
  figures: Standing[];
  wall: Line[];
  max: number;
  /** Each figure's width. */
  width: number;
}

export const VIEW = { width: 320, height: 238, floor: 190, top: 26, left: 46, right: 4 } as const;

/** Where `value` sits on the wall. */
export function heightOf(value: number, max: number): number {
  const v = Math.max(0, Math.min(value, max));
  return VIEW.floor - (v / max) * (VIEW.floor - VIEW.top);
}

/**
 * Lines them up lowest-paid first, you before anyone paid the same, and marks
 * the wall in round steps from zero up past the tallest (and past `also`, a
 * line drawn on the wall, such as the benchmark in today's prices).
 */
export function lineup(people: readonly Suspect[], also: readonly number[] = []): Lineup | null {
  const usable = people.filter((p) => Number.isFinite(p.value) && p.value > 0);
  if (!usable.length) return null;
  const tallest = Math.max(...usable.map((p) => p.value), ...also.filter((v) => Number.isFinite(v) && v > 0));
  const step = niceStep(tallest * 1.06, 5);
  const max = Math.ceil((tallest * 1.06) / step) * step;
  const order = [...usable].sort((a, b) => a.value - b.value || Number(Boolean(b.you)) - Number(Boolean(a.you)));
  const span = VIEW.width - VIEW.left - VIEW.right;
  const slot = span / order.length;
  const width = Math.min(26, slot * 0.56);
  const figures = order.map((p, i) => ({ ...p, x: VIEW.left + slot * (i + 0.5), top: heightOf(p.value, max) }));
  const wall: Line[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) wall.push({ value: v, y: heightOf(v, max) });
  return { figures, wall, max, width };
}

/**
 * One person, as tall as `top` says, standing on the floor: a head of a fixed
 * size on a body that takes the rest, so pay is height and nothing else.
 */
export function silhouette(x: number, top: number, width: number): { head: { cx: number; cy: number; r: number }; body: string } {
  const r = width * 0.24;
  const foot = VIEW.floor;
  const headTop = Math.min(top, foot - r * 3.5);
  const neck = headTop + r * 2 + 1;
  const tall = foot - neck;
  const shoulder = neck + Math.min(r * 1.2, tall * 0.12);
  const hip = neck + tall * 0.48;
  const crotch = neck + tall * 0.54;
  const w = width / 2;
  const f = (n: number) => Math.round(n * 10) / 10;
  const pts = [
    `M${f(x - w * 0.36)},${f(neck)}`,
    `Q${f(x - w)},${f(neck)} ${f(x - w)},${f(shoulder)}`,
    `L${f(x - w * 0.9)},${f(hip)}`,
    `L${f(x - w * 0.62)},${f(hip)}`,
    `L${f(x - w * 0.56)},${f(foot)}`,
    `L${f(x - w * 0.12)},${f(foot)}`,
    `L${f(x - w * 0.06)},${f(crotch)}`,
    `L${f(x + w * 0.06)},${f(crotch)}`,
    `L${f(x + w * 0.12)},${f(foot)}`,
    `L${f(x + w * 0.56)},${f(foot)}`,
    `L${f(x + w * 0.62)},${f(hip)}`,
    `L${f(x + w * 0.9)},${f(hip)}`,
    `L${f(x + w)},${f(shoulder)}`,
    `Q${f(x + w)},${f(neck)} ${f(x + w * 0.36)},${f(neck)}Z`,
  ];
  return { head: { cx: f(x), cy: f(headTop + r), r: f(r) }, body: pts.join("") };
}

/** The stamp's age, short enough for the stamp: "8 MO", "1½ YRS", "2 YRS". */
export function stampAge(years: number): string {
  const months = Math.max(1, Math.round(years * 12));
  if (months < 12) return `${months} MO`;
  const y = Math.floor(months / 12);
  const half = months - y * 12 >= 6 ? "½" : "";
  return `${y}${half} ${y === 1 && !half ? "YR" : "YRS"}`;
}
