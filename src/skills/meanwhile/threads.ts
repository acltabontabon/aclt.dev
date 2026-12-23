import { DAY } from "../timezone/zones";
import type { Atlas } from "../greet/art/engine";
import { buildAtlas } from "../greet/art/engine";
import { BIT, INK, resolveInks } from "./ink";
import { STEP, type Clockwork, type State } from "./moment";
import { subsolar, elevationFrom } from "./sun";

/**
 * Each place's day as a thread hanging under the map, on one shared
 * timeline: 24 hours across the full width, the same scale as the map, the
 * moment on the spine in the middle. Thickness is the hours the visitor set
 * (full while working, a line while awake, a few dots at night, a broken line
 * at weekends); colour is that place's own sun. Where everyone's thread is
 * full at once a column of brass shows through: a window. Local midnights
 * are marked where they fall, with the day they begin.
 *
 * The rows are DOM; this only reads where their threads are
 * (`[data-strand]`) and draws behind them.
 */

const RAD = Math.PI / 180;
const SD6 = Math.sin(6 * RAD);
const SD0 = Math.sin(-0.833 * RAD);
const SDM6 = Math.sin(-6 * RAD);
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

export interface LedgerInput {
  instant: number;
  clock: Clockwork;
  zones: string[];
}

interface Strand {
  y: number;
  zone?: string;
  at?: [number, number];
  together?: boolean;
}

export class Ledger {
  private input: LedgerInput | null = null;
  private atlas: Atlas | null = null;
  private inks: string[] = [];
  private dpr = 1;
  private cw = 7;
  private width = 0;
  private height = 0;
  private frame = 0;
  private cleanups: (() => void)[] = [];

  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
    this.root = root;
    this.canvas = canvas;
    this.ctx = ctx;
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(root);
    const theme = new MutationObserver(() => this.resize(true));
    // the theme is the one thing that recolours the inks; `style` also changes with the on-screen keyboard (--keyboard), which must not rebuild the canvas
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    this.cleanups.push(
      () => resize.disconnect(),
      () => theme.disconnect(),
    );
    this.resize(true);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.cleanups.forEach((fn) => fn());
  }

  set(input: LedgerInput) {
    this.input = input;
    this.schedule();
  }

  /** The rows moved (a place was added, removed, or a caption wrapped). */
  remeasure() {
    this.resize();
  }

  private schedule() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  private resize(force = false) {
    const rect = this.root.getBoundingClientRect();
    const width = Math.floor(rect.width);
    const height = Math.ceil(rect.height);
    if (width < 40) return;
    const target = Math.max(4.5, Math.min(7, width / 150));
    const cw = width / Math.round(width / target);
    if (!force && width === this.width && height === this.height && Math.abs(cw - this.cw) < 0.01) {
      this.schedule();
      return;
    }
    this.width = width;
    this.height = height;
    this.cw = cw;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    if (force || !this.atlas || Math.round(cw * this.dpr) !== this.atlas.W) {
      this.inks = resolveInks(this.root);
      this.atlas = buildAtlas([], this.inks, Math.max(2, Math.round(cw * this.dpr)), Math.max(4, Math.round(cw * 2 * this.dpr)));
    }
    this.schedule();
  }

  private strands(): Strand[] {
    const top = this.root.getBoundingClientRect().top;
    return [...this.root.querySelectorAll<HTMLElement>("[data-strand]")].map((el) => {
      const r = el.getBoundingClientRect();
      const lat = el.dataset.lat;
      const lon = el.dataset.lon;
      return {
        y: r.top - top + (r.height - this.cw * 2) / 2,
        zone: el.dataset.zone,
        at: lat && lon ? [Number(lat), Number(lon)] : undefined,
        together: el.dataset.strand === "together",
      };
    });
  }

  private draw() {
    const input = this.input;
    const atlas = this.atlas;
    if (!input || !atlas || this.width === 0) return;
    const ctx = this.ctx;
    const dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    const strands = this.strands();
    if (strands.length === 0) return;
    const { W, H, perRow, rowsPerColor } = atlas;
    const cols = Math.round(this.width / this.cw);
    const X = cols * 2;
    const spine = this.width / 2;
    const timeAt = (x: number) => input.instant + ((x + 0.5) / X - 0.5) * DAY;
    const xOf = (t: number) => spine + ((t - input.instant) / DAY) * this.width;
    const people = strands.filter((s) => s.zone && !s.together);

    // where everyone is working at once: windows, as brass columns behind everything
    const together: number[] = new Array(X).fill(0);
    if (people.length > 1) {
      for (let x = 0; x < X; x++) {
        const t = timeAt(x);
        let n = 0;
        for (const p of people) if (input.clock.state(p.zone!, t) === "work") n++;
        together[x] = n / people.length;
      }
      // a window's two edges, as dotted brass hairlines through every thread
      const first = strands[0].y - this.cw * 0.8;
      const last = strands[strands.length - 1].y + this.cw * 2.8;
      ctx.fillStyle = this.inks[INK.brass];
      ctx.globalAlpha = 0.55;
      const edge = (x: number) => {
        const px = Math.round(((x / X) * this.width) * dpr);
        for (let y = first; y < last; y += 4) ctx.fillRect(px, Math.round(y * dpr), Math.max(1, Math.round(dpr)), Math.max(1, Math.round(1.5 * dpr)));
      };
      for (let x = 0; x < X; x++) {
        const all = together[x] === 1;
        const before = x > 0 && together[x - 1] === 1;
        if (all && !before && x > 0) edge(x);
        if (!all && before) edge(x);
      }
      ctx.globalAlpha = 1;
    }

    // the spine: the moment, through every thread
    ctx.fillStyle = this.inks[INK.text];
    ctx.globalAlpha = 0.28;
    ctx.fillRect(Math.round(spine * dpr), 0, Math.max(1, Math.round(dpr)), this.canvas.height);
    ctx.globalAlpha = 1;

    const blit = (bits: number, ink: number, alpha: number, c: number, y: number) => {
      if (!bits || alpha < 0.02) return;
      ctx.globalAlpha = alpha > 1 ? 1 : alpha;
      ctx.drawImage(atlas.canvas, (bits % perRow) * W, (ink * rowsPerColor + Math.floor(bits / perRow)) * H, W, H, c * W, Math.round(y * dpr), W, H);
    };

    ctx.font = `500 ${Math.round(10 * dpr)}px "Geist Mono Variable", ui-monospace, monospace`;
    ctx.textBaseline = "top";
    // a word beside a tick: after it, or before it where it would run off the end of the thread
    const beside = (text: string, x: number, y: number) => {
      const wide = ctx.measureText(text).width / dpr;
      ctx.fillText(text, Math.round((x + 4 + wide <= this.width ? x + 4 : x - 4 - wide) * dpr), Math.round((y + this.cw * 2 + 3) * dpr));
    };

    for (const s of strands) {
      if (s.together) {
        if (people.length < 2) continue;
        for (let c = 0; c < cols; c++) {
          let bits = 0;
          let full = 0;
          for (let dx = 0; dx < 2; dx++) {
            const x = c * 2 + dx;
            const f = together[x];
            if (f === 1) {
              bits |= BIT[dx][0] | BIT[dx][1] | BIT[dx][2] | BIT[dx][3];
              full++;
            } else if (f >= 0.5) bits |= BIT[dx][1] | BIT[dx][2];
            else if (f > 0 && x % 2 === 0) bits |= BIT[dx][1];
          }
          blit(bits, full ? INK.brass : INK.faint, full ? 1 : 0.55, c, s.y);
        }
        continue;
      }
      if (!s.zone) continue;
      // the sun along this place's day: one position per dot column
      for (let c = 0; c < cols; c++) {
        let bits = 0;
        let weight = 0;
        let light = 0;
        for (let dx = 0; dx < 2; dx++) {
          const x = c * 2 + dx;
          const t = timeAt(x);
          const state: State = input.clock.state(s.zone, t);
          if (state === "work") {
            bits |= BIT[dx][0] | BIT[dx][1] | BIT[dx][2] | BIT[dx][3];
            weight = Math.max(weight, 3);
          } else if (state === "early" || state === "late") {
            bits |= BIT[dx][1] | BIT[dx][2];
            weight = Math.max(weight, 2);
          } else if (state === "weekend") {
            if (x % 2 === 0) bits |= BIT[dx][1] | BIT[dx][2];
            weight = Math.max(weight, 1.5);
          } else if (x % 2 === 0) {
            bits |= BIT[dx][x % 4 === 0 ? 1 : 2];
            weight = Math.max(weight, 1);
          }
          if (s.at) {
            const sun = subsolar(t);
            light += Math.sin(elevationFrom(sun, s.at[0], s.at[1]) * RAD);
          }
        }
        let ink = INK.text;
        if (s.at) {
          const l = light / 2;
          ink = l >= SD6 ? INK.day : l >= SD0 ? INK.low : l >= SDM6 ? INK.dusk : INK.night;
        }
        const alpha = weight >= 3 ? 0.95 : weight >= 2 ? 0.8 : weight >= 1.5 ? 0.7 : 0.6;
        blit(bits, ink, alpha, c, s.y);
      }
      // local midnights: a tick and the day that begins
      const from = Math.floor(timeAt(0) / STEP) * STEP;
      const to = timeAt(X - 1);
      const first = input.clock.wall(s.zone, from);
      let prev = first.day;
      let prevMinute = first.hour * 60 + first.minute;
      for (let t = from + STEP; t <= to; t += STEP) {
        const w = input.clock.wall(s.zone, t);
        const minute = w.hour * 60 + w.minute;
        // the clocks changed: a quarter of an hour passed, but the wall moved by more or less
        const moved = (((minute - prevMinute) % 1440) + 1440) % 1440;
        prevMinute = minute;
        if (moved !== 15) {
          const x = xOf(t);
          const shift = moved - 15 > 720 ? moved - 15 - 1440 : moved - 15;
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = this.inks[INK.low];
          ctx.fillRect(Math.round(x * dpr), Math.round((s.y - this.cw * 0.7) * dpr), Math.max(1, Math.round(dpr)), Math.round(this.cw * 3.4 * dpr));
          const label = `clocks ${shift > 0 ? "+" : "−"}${Math.abs(shift) % 60 === 0 ? `${Math.abs(shift) / 60} h` : `${Math.abs(shift)} min`}`;
          beside(label, x, s.y);
        }
        if (w.day === prev) continue;
        prev = w.day;
        const x = xOf(t);
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = this.inks[INK.faint];
        ctx.fillRect(Math.round(x * dpr), Math.round((s.y - this.cw * 0.7) * dpr), Math.max(1, Math.round(dpr)), Math.round(this.cw * 3.4 * dpr));
        ctx.globalAlpha = 0.85;
        beside(`${DAYS[w.weekday]} ${w.day}`, x, s.y);
      }
      // the moment on this thread
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.inks[INK.brass];
      ctx.beginPath();
      ctx.arc(spine * dpr, (s.y + this.cw) * dpr, 2.6 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
