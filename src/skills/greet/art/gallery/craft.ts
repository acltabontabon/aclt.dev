import { rng } from "@/terminal/lib/seed";
import { fine, heroCells, oriented, put, putPx, sculpt, type SystemSpec } from "../draw";
import { clamp, easeOut, G, hash2, noise, smooth, type World } from "../engine";
import type { Piece } from "./types";

/**
 * Ten crafts, each a way of making something by hand: a typewriter's page, a
 * risograph print, a cross-stitch sampler, a neon sign, a chalkboard, a
 * mosaic, a rose window, a paper shadow box, a crocheted doily and floating
 * ink. The name stays the hero in each; the craft is what surrounds it.
 *
 * Times are the artwork's own age, scaled by the personality's speed, so a
 * still (reduced motion, the image export) is the same picture every time.
 */

/** How much room the art has at a cell: none where text sits. */
const room = (w: World, i: number) => 1 - w.quiet[i];

// ───────── typewriter: a page being typed, the carriage returning ─────────

const typewriter: SystemSpec = {
  // typed marks x = - : ; / , . ~ ' ; the guide ^ ; the bell *
  glyphs: ["x", "=", "-", ":", ";", "/", ",", ".", "~", "'", "^", "*"],
  create(w0, x) {
    const random = rng(x.seed);
    const hc = heroCells(w0);
    const s0 = x.seed % 9973;
    // weighted: mostly x, the rest punctuation of about a letter's weight
    const MARKS = [0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 5, 8, 8, 9];
    const pad = Math.max(2, Math.round((hc.c1 - hc.c0) * 0.07));
    const left = hc.c0 + pad;
    const right = hc.c1 - pad;
    const width = Math.max(4, right - left + 1);
    // the line being typed sits low on the page; everything above it is already typed, double-spaced
    const cur = Math.max(hc.r0, hc.r1 - 2);
    const line = new Int16Array(width);
    const other = new Int16Array(width);
    const struck = new Float32Array(width).fill(-99);
    const compose = (m: number, out: Int16Array): number => {
      out.fill(-1);
      const starts = hash2(m, 1, s0) < 0.2;
      const ends = hash2(m + 1, 1, s0) < 0.2;
      const limit = ends ? Math.floor(width * (0.3 + 0.45 * hash2(m, 2, s0))) : width - Math.floor(hash2(m, 3, s0) * 5);
      let pos = starts ? 4 : 0;
      let last = 0;
      while (pos < limit) {
        const len = 2 + Math.floor(hash2(m, pos, s0 + 5) * 7);
        if (pos + len > limit) break;
        for (let j = 0; j < len; j++) out[pos + j] = MARKS[Math.floor(hash2(m * 131 + pos + j, j, s0 + 9) * MARKS.length)];
        if (hash2(m, pos, s0 + 11) < 0.16) out[pos + len - 1] = hash2(m, pos, s0 + 12) < 0.5 ? 6 : 7;
        last = pos + len;
        pos += len + 1;
      }
      return last;
    };
    let n = 1000 + Math.floor(random() * 1e5);
    let lineLen = compose(n, line);
    let k = Math.floor(random() * lineLen * 0.7);
    let acc = 0;
    let pause = 0;
    let rang = -99;
    // a tap: keys striking all at once
    const BURSTS = 5;
    const bx = new Float32Array(BURSTS);
    const by = new Float32Array(BURSTS);
    const bat = new Float32Array(BURSTS).fill(-99);
    let next = 0;
    return {
      step(w, L, dt, age) {
        const s = w.motion.speed;
        const T = age * s;
        // the typist: bursts and hesitations, then the carriage return
        if (pause > 0) {
          pause -= dt * s;
          if (pause <= 0) {
            n++;
            lineLen = compose(n, line);
            struck.fill(-99);
            k = 0;
          }
        } else {
          acc += dt * s * 13 * (0.45 + 1.1 * noise(T * 0.8, 3, s0));
          while (acc >= 1) {
            acc -= 1;
            if (k < lineLen) {
              if (line[k] >= 0) struck[k] = age;
              k++;
            } else {
              pause = 0.6;
              rang = age;
              break;
            }
          }
        }
        // the page: every second row a typed line, the oldest at the top
        for (let j = 0; cur - 2 * j >= hc.r0; j++) {
          const r = cur - 2 * j;
          const src = j === 0 ? line : other;
          if (j > 0) compose(n - j, other);
          const until = j === 0 ? k : width;
          const depth = 0.65 + 0.35 * ((r - hc.r0) / Math.max(1, cur - hc.r0));
          for (let p = 0; p < until; p++) {
            const g = src[p];
            if (g < 0) continue;
            const c = left + p;
            const i = r * w.cols + c;
            // the lines run round the name, as text round a picture
            if (w.hasName && r >= w.box.r0 && r <= w.box.r1 && c >= w.box.c0 - 2 && c <= w.box.c1 + 2) continue;
            const clear = smooth(w.ch * 0.8, w.ch * 2.4, w.dist[i]) * room(w, i);
            if (clear <= 0.02) continue;
            const ink = 0.36 + 0.2 * w.hash[i];
            const fresh = j === 0 ? Math.exp(-(age - struck[p]) * 1.6) : 0;
            const col = j === 0 && age - struck[p] < 0.09 ? 3 : fresh > 0.3 ? 1 : 0;
            put(w, L, c, r, G(g), (ink * depth + 0.5 * fresh) * clear, col);
          }
        }
        // the guide under the type, sliding home on a return; the bell at the margin
        const at = pause > 0 ? Math.round(lineLen * (pause / 0.6)) : k;
        const guide = left + Math.min(at, width - 1);
        if (cur + 1 < w.rows) put(w, L, guide, cur + 1, G(10), 0.5 * room(w, (cur + 1) * w.cols + guide), 0);
        const bell = age - rang;
        const bc = Math.min(w.cols - 1, right + 2);
        if (bell < 0.5) put(w, L, bc, cur, G(11), (1 - bell * 2) * room(w, cur * w.cols + bc), 3);
        // the name, typed letter by letter when the page opens, its ribbon slipping red along the bottom
        const front = w.box.c0 + (age - 0.3) * s * 42;
        const red = w.box.r1 - Math.max(0, Math.round((w.box.r1 - w.box.r0) * 0.16));
        sculpt(w, L, {
          color: (c, r) => (c > front - 2 ? 3 : r >= red && r > w.box.r0 ? 2 : 1),
          alpha: (c, _r, i) => (c < front ? 0.84 + 0.16 * w.hash[i] : 0),
          odd: x.odd,
        });
        for (let b = 0; b < BURSTS; b++) {
          const e = (age - bat[b]) * Math.max(0.7, s);
          if (e < 0 || e > 1) continue;
          const c0 = Math.floor(bx[b] / w.cw);
          const r0 = Math.floor(by[b] / w.ch);
          for (let ray = 0; ray < 10; ray++) {
            const ang = (ray / 10) * Math.PI * 2 + hash2(b, ray, 3) * 0.5;
            const reach = easeOut(e * 5) * (1.5 + 2.5 * hash2(ray, b, 5));
            for (let step = 1; step <= Math.ceil(reach); step++) {
              const c = Math.round(c0 + Math.cos(ang) * step * 1.7);
              const r = Math.round(r0 + Math.sin(ang) * step);
              const fade = (1 - e) * (1 - (step - 1) / (reach + 1));
              put(w, L, c, r, G(MARKS[(ray * 7 + step) % MARKS.length]), fade, step === Math.ceil(reach) ? 3 : 1);
            }
          }
          put(w, L, c0, r0, G(11), 1 - e, 3);
        }
      },
      touch(_w, tx, ty, age) {
        bx[next] = tx;
        by[next] = ty;
        bat[next] = age;
        next = (next + 1) % BURSTS;
      },
    };
  },
};

// ───────── halftone: a two-colour risograph, a little off register ─────────

const halftone: SystemSpec = {
  // dots by size
  glyphs: ["·", "∙", "•", "●"],
  create(w0, x) {
    const random = rng(x.seed);
    const H = w0.hero;
    const s0 = x.seed % 7919;
    const leftSun = random() < 0.5;
    const sun = {
      x: H.x + H.w * (leftSun ? 0.12 + random() * 0.1 : 0.78 + random() * 0.1),
      y: H.y + H.h * (0.28 + random() * 0.14),
      r: Math.min(H.h * 0.36, H.w * 0.22),
    };
    const clouds = Array.from({ length: 3 }, () => ({
      u: random(),
      v: 0.12 + random() * 0.3,
      rx: H.w * (0.09 + random() * 0.08),
      ry: H.h * (0.07 + random() * 0.05),
      drift: 0.006 + random() * 0.008,
    }));
    const hill = random() * 10;
    const shifted = new Float32Array(w0.dw * w0.dh);
    const SPLATS = 6;
    const sx = new Float32Array(SPLATS);
    const sy = new Float32Array(SPLATS);
    const sat = new Float32Array(SPLATS).fill(-99);
    let next = 0;
    const size = (t: number) => (t < 0.36 ? 0 : t < 0.55 ? 1 : t < 0.76 ? 2 : 3);
    return {
      step(w, L, _dt, age) {
        const s = w.motion.speed;
        const T = age * s;
        const hc = heroCells(w);
        const sunY = sun.y + Math.sin(T * 0.07) * H.h * 0.04;
        for (let r = hc.r0; r <= hc.r1; r++) {
          const y = (r + 0.5) * w.ch;
          const floorY = H.y + H.h * 0.8;
          const sky = smooth(H.y + H.h * 0.78, H.y, y) * 0.9;
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            const clear = smooth(w.ch * 0.5, w.ch * 2.2, w.dist[i]) * room(w, i);
            if (clear <= 0.02) continue;
            const x = (c + 0.5) * w.cw;
            const grain = (w.hash[i] - 0.5) * 0.14;
            // the third ink, spilled: it prints over both screens
            let spill = 0;
            for (let b = 0; b < SPLATS; b++) {
              const e = age - sat[b];
              if (e < 0 || e > 7) continue;
              const R = 44 * easeOut(e * 6);
              const dx = x - sx[b];
              const dy = y - sy[b];
              if (Math.abs(dx) > R * 3 || Math.abs(dy) > R * 3) continue;
              const fade = 1 - smooth(3, 7, e);
              let v = smooth(R * 1.05, R * 0.45, Math.hypot(dx, dy * 1.3));
              for (let d = 0; d < 7; d++) {
                const ang = hash2(b, d, s0) * Math.PI * 2;
                const reach = R * (1.25 + hash2(d, b, s0 + 1) * 1.1);
                const dr = R * (0.12 + 0.16 * hash2(d, b, s0 + 2));
                v = Math.max(v, smooth(dr * 1.2, dr * 0.3, Math.hypot(dx - Math.cos(ang) * reach, (dy - Math.sin(ang) * reach) * 1.3)));
              }
              spill = Math.max(spill, v * fade);
            }
            if (spill > 0.25) {
              put(w, L, c, r, G(size(spill + grain)), (0.6 + 0.4 * spill) * clear, 3);
              continue;
            }
            let tone: number;
            let col: number;
            if (((c + r) & 1) === 0) {
              // the pink screen: a sun and the ground
              const d = Math.hypot(x - sun.x, (y - sunY) * 1.15) / sun.r;
              const disc = Math.max(smooth(1.04, 0.62, d) * (1 - 0.2 * d), smooth(1.9, 1.05, d) * 0.42);
              const ground = H.y + H.h * (0.66 + 0.06 * Math.sin(x / 95 + hill + T * 0.05) + 0.03 * Math.sin(x / 37 + hill * 2));
              const land = smooth(ground - 10, ground + 60, y) * 0.98;
              tone = Math.max(disc, land, smooth(floorY + 40, H.y + H.h, y) * 0.4);
              col = 1;
            } else {
              // the blue screen: the sky thinning downwards, clouds drifting through it
              let cloud = 0;
              for (const cl of clouds) {
                const cx = (((cl.u + T * cl.drift) % 1.3) - 0.15) * H.w + H.x;
                const dx = (x - cx) / cl.rx;
                const dy = (y - (H.y + cl.v * H.h)) / cl.ry;
                const q = dx * dx + dy * dy;
                if (q < 4) cloud = Math.max(cloud, Math.exp(-q * 1.2));
              }
              const sea = smooth(H.y + H.h * 0.86, H.y + H.h, y) * 0.5;
              tone = Math.max(sky - cloud * 0.5, cloud * 0.85, sea);
              col = 2;
            }
            tone += grain;
            if (tone < 0.18) continue;
            put(w, L, c, r, G(size(tone)), (0.45 + 0.5 * tone) * clear, col);
          }
        }
        // the name in pink, with its blue plate a dot or two off register
        const { dw, dh, presence } = w;
        const ox = 2 + Math.round(Math.sin(T * 0.21) * 0.8);
        const oy = 1;
        shifted.fill(0);
        for (let Y = oy; Y < dh; Y++) {
          const from = (Y - oy) * dw;
          const to = Y * dw;
          for (let X = ox; X < dw; X++) shifted[to + X] = presence[from + X - ox];
        }
        sculpt(w, L, { source: shifted, color: 2, alpha: 0.62, odd: x.odd });
        sculpt(w, L, { color: 1, alpha: 1, odd: x.odd });
      },
      touch(_w, tx, ty, age) {
        sx[next] = tx;
        sy[next] = ty;
        sat[next] = age;
        next = (next + 1) % SPLATS;
      },
    };
  },
};

// ───────── cross-stitch: a sampler, stitched while you watch ─────────

/** Small cross-stitch charts: a digit is a palette slot, a dot is bare cloth. */
const CHARTS = [
  [".11.11.", "1111111", ".11111.", "..111..", "...1..."], // heart
  ["...2...", "..222..", ".22222.", "2222222", "...0..."], // pine
  ["..3..", ".1.1.", "3.3.3", ".1.1.", "..3.."], // diamond
  ["..3..", "33333", ".3.3."], // star
  [".2.2.2.", "2.2.2.2"], // a little band
  ["1...1", ".1.1.", "..3..", ".1.1.", "1...1"], // a snowflake-ish cross
  ["..111..", ".11311.", ".13331.", "..111..", "2..2..2", ".2.2.2.", "..222.."], // a rose
  ["1.1.1", "11111", ".111.", "..2..", "2.2.2", ".222."], // a tulip
  [".11.....", "1111..11", ".1111111", "...2..2."], // a bird
];
const FLOWER = [".1.1.", "11311", ".1.1.", "..2..", ".22.."];

const crossstitch: SystemSpec = {
  // full stitch, half stitch, cloth, backstitch
  glyphs: ["╳", "╱", "·", "─", "│", "┼"],
  create(w0, x) {
    const hc = heroCells(w0);
    const L0 = hc.c0 + 2;
    const R0 = hc.c1 - 2;
    const T0 = hc.r0 + 1;
    const B0 = hc.r1 - 1;
    // every stitch: where, which slot, and when it's made (in seconds of the artwork's own time)
    const MAX = 2400;
    const sc = new Int16Array(MAX);
    const sr = new Int16Array(MAX);
    const sslot = new Uint8Array(MAX);
    const stime = new Float32Array(MAX);
    let count = 0;
    let fixed = 0;
    const add = (c: number, r: number, slot: number, t: number) => {
      if (count >= MAX) return;
      sc[count] = c;
      sr[count] = r;
      sslot[count] = slot;
      stime[count] = t;
      count++;
    };
    // the border, stitched round the edge: a band of three and an accent
    const BAND = [2, 2, 2, -1, 3, -1];
    const ring: [number, number][] = [];
    for (let c = L0; c < R0; c++) ring.push([c, T0]);
    for (let r = T0; r < B0; r++) ring.push([R0, r]);
    for (let c = R0; c > L0; c--) ring.push([c, B0]);
    for (let r = B0; r > T0; r--) ring.push([L0, r]);
    ring.forEach(([c, r], k) => {
      const slot = BAND[k % BAND.length];
      if (slot >= 0) add(c, r, slot, 0.2 + (k / ring.length) * 3.2);
    });
    for (const [c, r] of [[L0, T0], [R0, T0], [L0, B0], [R0, B0]]) add(c, r, 1, 3.5);
    const borderEnd = count;
    const occupied = new Uint8Array(w0.cols * w0.rows);
    let version = -1;
    const lay = (w: World, chart: string[], c0: number, r0: number, start: number, gap: number) => {
      let k = 0;
      chart.forEach((row, dr) => {
        for (let dc = 0; dc < row.length; dc++) {
          if (row[dc] === ".") continue;
          const c = c0 + dc;
          const r = r0 + dr;
          if (c < 0 || r < 0 || c >= w.cols || r >= w.rows) continue;
          const i = r * w.cols + c;
          if (w.dist[i] < w.cw) continue;
          add(c, r, Number(row[dc]), start + gap * k++);
        }
      });
    };
    // motifs wherever the name leaves room, rebuilt when the name changes
    const motifs = (w: World, age: number) => {
      count = borderEnd;
      occupied.fill(0);
      const random = rng(x.seed + w.version * 7);
      const iL = L0 + 3;
      const iR = R0 - 3;
      const iT = T0 + 2;
      const iB = B0 - 2;
      const want = Math.min(14, Math.round(((iR - iL) * (iB - iT)) / 150 * w.motion.density) + 1);
      const begin = Math.max(1.4, age * w.motion.speed);
      let placed = 0;
      for (let tries = 0; tries < 300 && placed < want; tries++) {
        const chart = CHARTS[Math.floor(random() * CHARTS.length)];
        const h = chart.length;
        const wd = chart[0].length;
        const c0 = iL + Math.floor(random() * Math.max(1, iR - iL - wd));
        const r0 = iT + Math.floor(random() * Math.max(1, iB - iT - h + 1));
        if (c0 + wd > iR + 1 || r0 + h > iB + 1) continue;
        let ok = true;
        for (let r = r0 - 1; r <= r0 + h && ok; r++) {
          for (let c = c0 - 2; c <= c0 + wd + 1 && ok; c++) {
            if (c < 0 || r < 0 || c >= w.cols || r >= w.rows) continue;
            const i = r * w.cols + c;
            if (occupied[i] || w.dist[i] < w.ch * 1.1 || w.quiet[i] > 0.2) ok = false;
          }
        }
        if (!ok) continue;
        for (let r = r0 - 1; r <= r0 + h; r++) for (let c = c0 - 2; c <= c0 + wd + 1; c++) if (c >= 0 && r >= 0 && c < w.cols && r < w.rows) occupied[r * w.cols + c] = 1;
        lay(w, chart, c0, r0, begin + placed * 0.4, 0.045);
        placed++;
      }
      fixed = count;
    };
    // flowers stitched by hand, kept in a ring of their own
    const FLOWERS = 10;
    const fc = new Int16Array(FLOWERS);
    const fr = new Int16Array(FLOWERS);
    const fat = new Float32Array(FLOWERS).fill(-99);
    let nextFlower = 0;
    return {
      step(w, L, _dt, age) {
        if (version !== w.version) {
          version = w.version;
          motifs(w, age);
        }
        const s = w.motion.speed;
        const T = age * s;
        count = fixed;
        for (let f = 0; f < FLOWERS; f++) if (fat[f] > -99) lay(w, FLOWER, fc[f], fr[f], fat[f], 0.05);
        // the cloth, and the backstitched frame inside the border
        for (let r = T0 + 1; r < B0; r++) {
          for (let c = L0 + 1; c < R0; c++) {
            const i = r * w.cols + c;
            const frame = r === T0 + 1 || r === B0 - 1 || c === L0 + 1 || c === R0 - 1;
            if (frame) {
              const corner = (r === T0 + 1 || r === B0 - 1) && (c === L0 + 1 || c === R0 - 1);
              const g = corner ? 5 : r === T0 + 1 || r === B0 - 1 ? 3 : 4;
              put(w, L, c, r, G(g), 0.3 * smooth(0, 1.2, T - 3.4) * room(w, i), 0);
            } else if (w.dist[i] > w.cw) put(w, L, c, r, G(2), (0.07 + 0.04 * w.hash[i]) * room(w, i), 0);
          }
        }
        for (let k = 0; k < count; k++) {
          const e = T - stime[k];
          if (e < 0) continue;
          const c = sc[k];
          const r = sr[k];
          const i = r * w.cols + c;
          // silk catches the light in a slow diagonal sheen
          const sheen = 0.78 + 0.22 * Math.sin(c * 0.42 + r * 0.9 - T * 1.2);
          put(w, L, c, r, G(e < 0.12 ? 1 : 0), (e < 0.12 ? 0.7 : 0.9 * sheen) * room(w, i), sslot[k]);
        }
        sculpt(w, L, { color: 1, alpha: 1, odd: x.odd });
      },
      touch(w, tx, ty, age) {
        fc[nextFlower] = Math.floor(tx / w.cw) - 2;
        fr[nextFlower] = Math.floor(ty / w.ch) - 2;
        fat[nextFlower] = age * w.motion.speed;
        nextFlower = (nextFlower + 1) % FLOWERS;
      },
    };
  },
};

// ───────── neon: the name bent in glass, buzzing on a brick wall ─────────

const neon: SystemSpec = {
  // bricks, the sign's frame, sparks
  glyphs: ["─", "┬", "┴", "│", "'", "╭", "╮", "╰", "╯", "✦", "·", "*"],
  create(w0, x) {
    const s0 = x.seed % 4999;
    const core = new Uint8Array(w0.dw * w0.dh);
    const coreSrc = new Float32Array(w0.dw * w0.dh);
    const inside = new Float32Array(w0.dw * w0.dh);
    let version = -1;
    // the tube runs down the middle of each stroke: dots far enough from the letter's edge
    const bend = (w: World) => {
      const { dw, dh, mask } = w;
      const BIG = 1e6;
      for (let j = 0; j < mask.length; j++) inside[j] = mask[j] > 0.42 ? BIG : 0;
      for (let Y = 0; Y < dh; Y++) {
        for (let X = 0; X < dw; X++) {
          const j = Y * dw + X;
          if (!inside[j]) continue;
          let d = inside[j];
          d = Math.min(d, X > 0 ? inside[j - 1] + 1 : 1, Y > 0 ? inside[j - dw] + 1 : 1);
          if (X > 0 && Y > 0) d = Math.min(d, inside[j - dw - 1] + 1.4);
          if (X < dw - 1 && Y > 0) d = Math.min(d, inside[j - dw + 1] + 1.4);
          inside[j] = d;
        }
      }
      for (let Y = dh - 1; Y >= 0; Y--) {
        for (let X = dw - 1; X >= 0; X--) {
          const j = Y * dw + X;
          if (!inside[j]) continue;
          let d = inside[j];
          d = Math.min(d, X < dw - 1 ? inside[j + 1] + 1 : 1, Y < dh - 1 ? inside[j + dw] + 1 : 1);
          if (X < dw - 1 && Y < dh - 1) d = Math.min(d, inside[j + dw + 1] + 1.4);
          if (X > 0 && Y < dh - 1) d = Math.min(d, inside[j + dw - 1] + 1.4);
          inside[j] = d;
        }
      }
      // the stroke's usual half-width: a high percentile, so joins don't count
      const hist = new Uint32Array(64);
      let n = 0;
      for (let j = 0; j < inside.length; j++) {
        if (!inside[j]) continue;
        hist[Math.min(63, Math.round(inside[j] * 2))]++;
        n++;
      }
      let seen = 0;
      let half = 2;
      for (let b = 0; b < 64; b++) {
        seen += hist[b];
        if (seen >= n * 0.88) {
          half = b / 2;
          break;
        }
      }
      const thr = Math.max(1.4, half * 0.62);
      for (let j = 0; j < core.length; j++) core[j] = inside[j] >= thr ? 1 : 0;
    };
    // a tap: the wiring complains; sparks fall
    const SPARKS = 12;
    const px = new Float32Array(SPARKS);
    const py = new Float32Array(SPARKS);
    const vx = new Float32Array(SPARKS);
    const vy = new Float32Array(SPARKS);
    let poked = -99;
    const stutter = (e: number) => (e < 0.07 ? 0.1 : e < 0.16 ? 0.9 : e < 0.46 ? 0.05 : e < 0.55 ? 0.75 : e < 0.7 ? 0.15 : e < 0.78 ? 0.6 : 1);
    return {
      step(w, L, dt, age) {
        if (version !== w.version) {
          version = w.version;
          bend(w);
        }
        const s = w.motion.speed;
        const T = age * s;
        const hc = heroCells(w);
        // the sign's power: switched on as the page opens, a steady hum, and whatever the tap did
        let on = age < 0.35 ? 0 : age < 1.5 ? (hash2(Math.floor(age * 11), 1, s0) < (age - 0.35) / 1.15 ? 1 : 0.08) : 1;
        if (age - poked < 0.8) on *= stutter(age - poked);
        on *= 0.93 + 0.07 * hash2(Math.floor(age * 18), 7, s0);
        // one letter's worth of tube on a bad transformer, now and then
        const fault = Math.floor(T / 7);
        const faultOn = T - fault * 7 < 1.3 && hash2(Math.floor(age * 15), fault, s0) < 0.35;
        const span = Math.max(4, Math.round(((w.box.r1 - w.box.r0 + 1) * w.ch * 0.6) / w.cw));
        const fa = w.box.c0 + Math.floor(hash2(fault, 3, s0) * Math.max(1, w.box.c1 - w.box.c0 - span));
        const fb = fa + span;
        // the frame round the sign
        const fl = Math.max(hc.c0, w.box.c0 - 4);
        const fr = Math.min(hc.c1, w.box.c1 + 4);
        const ft = Math.max(hc.r0, w.box.r0 - 2);
        const fbm = Math.min(hc.r1, w.box.r1 + 2);
        const frameOn = age < 0.9 ? 0 : (age - poked < 0.8 ? stutter(age - poked - 0.1) : 1) * (0.9 + 0.1 * hash2(Math.floor(age * 9), 9, s0));
        // the wall, lit by the sign
        for (let r = hc.r0; r <= hc.r1; r++) {
          const mortar = r % 2 === 0;
          const course = mortar ? r / 2 : (r - 1) / 2;
          const shift = (k: number) => (((k % 2) + 2) % 2) * 3;
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            let g = -1;
            if (mortar) {
              g = 0;
              if ((c + shift(course - 1)) % 6 === 0) g = 2;
              else if ((c + shift(course)) % 6 === 0) g = 1;
            } else if ((c + shift(course)) % 6 === 0) g = 3;
            else if (w.hash[i] > 0.94) g = 4;
            if (g < 0) continue;
            const d = w.dist[i];
            const gap = smooth(w.cw * 0.5, w.ch * 1.6, d);
            if (gap <= 0) continue;
            const lit = on * Math.exp(-d / 85);
            const dx = Math.max(fl - c, 0, c - fr) * w.cw;
            const dy = Math.max(ft - r, 0, r - fbm) * w.ch;
            const edge = Math.min(Math.abs(c - fl) * w.cw, Math.abs(c - fr) * w.cw, Math.abs(r - ft) * w.ch, Math.abs(r - fbm) * w.ch);
            const lit2 = frameOn * Math.exp(-Math.hypot(dx, dy) / 40 - (dx || dy ? 0 : edge / 50)) * 0.7;
            const weather = 0.1 + 0.07 * noise(c * 0.13, r * 0.3, s0);
            const a = (weather + 0.45 * Math.max(lit, lit2)) * gap * room(w, i);
            put(w, L, c, r, G(g), a, lit > 0.32 && lit >= lit2 ? 1 : lit2 > 0.3 ? 2 : 0);
          }
        }
        // the frame's own tube
        if (w.hasName && frameOn > 0.05) {
          const a = 0.9 * frameOn;
          for (let c = fl + 1; c < fr; c++) {
            put(w, L, c, ft, G(0), a * room(w, ft * w.cols + c), 2);
            put(w, L, c, fbm, G(0), a * room(w, fbm * w.cols + c), 2);
          }
          for (let r = ft + 1; r < fbm; r++) {
            put(w, L, fl, r, G(3), a * room(w, r * w.cols + fl), 2);
            put(w, L, fr, r, G(3), a * room(w, r * w.cols + fr), 2);
          }
          const at = (c: number, r: number) => (c >= 0 && r >= 0 && c < w.cols && r < w.rows ? room(w, r * w.cols + c) : 0);
          put(w, L, fl, ft, G(5), a * at(fl, ft), 2);
          put(w, L, fr, ft, G(6), a * at(fr, ft), 2);
          put(w, L, fl, fbm, G(7), a * at(fl, fbm), 2);
          put(w, L, fr, fbm, G(8), a * at(fr, fbm), 2);
          const tw = 0.55 + 0.45 * Math.sin(T * 2.3);
          put(w, L, fr + 1, ft - 1, G(9), tw * frameOn * at(fr + 1, ft - 1), 3);
          put(w, L, fl - 1, fbm + 1, G(9), (1.1 - tw) * frameOn * at(fl - 1, fbm + 1), 3);
        }
        // the name: the glass glowing pink around a white-hot core, or dark glass when it's off
        const { presence } = w;
        for (let j = 0; j < core.length; j++) coreSrc[j] = core[j] ? presence[j] : 0;
        const lvl = (c: number) => (faultOn && c >= fa && c <= fb ? 0.15 : 1) * on;
        sculpt(w, L, {
          color: (c) => (lvl(c) > 0.4 ? 1 : 0),
          alpha: (c, _r, i) => (lvl(c) > 0.4 ? (fine(w) ? 1 : 0.5 + 0.2 * lvl(c) + 0.1 * w.hash[i]) : 0.42),
          odd: x.odd,
        });
        // letters too small to have a core are all glow
        if (!fine(w)) sculpt(w, L, { source: coreSrc, color: 3, alpha: (c) => (lvl(c) > 0.4 ? lvl(c) : 0), odd: x.odd });
        // sparks
        for (let p = 0; p < SPARKS; p++) {
          const e = age - poked;
          if (e > 1.2) break;
          vy[p] += 520 * dt;
          px[p] += vx[p] * dt;
          py[p] += vy[p] * dt;
          putPx(w, L, px[p], py[p], G(p % 3 === 0 ? 11 : p % 2 ? 10 : 4), 1 - e / 1.2, 3);
        }
      },
      touch(_w, tx, ty, age) {
        poked = age;
        for (let p = 0; p < SPARKS; p++) {
          const ang = -Math.PI / 2 + (hash2(p, Math.floor(age * 10), s0) - 0.5) * 2.6;
          const v = 90 + 200 * hash2(p, 5, Math.floor(age * 10));
          px[p] = tx;
          py[p] = ty;
          vx[p] = Math.cos(ang) * v;
          vy[p] = Math.sin(ang) * v;
        }
      },
    };
  },
};

// ───────── chalk: doodles in the margins of the name ─────────

interface Doodle {
  c: Int16Array;
  r: Int16Array;
  g: Uint8Array;
  f: Float32Array;
  n: number;
  x: number;
  y: number;
  R: number;
  at: number;
  dur: number;
  /** When it's rubbed out, or never. */
  gone: number;
  col: number;
  kind: "auto" | "fixed" | "user";
}

type Stroke = number[];

function shapeOf(kind: number, x: number, y: number, R: number): Stroke[] {
  const out: Stroke[] = [];
  const arc = (n: number, f: (t: number) => [number, number]) => {
    const s: Stroke = [];
    for (let k = 0; k <= n; k++) {
      const [px, py] = f(k / n);
      s.push(x + px, y + py);
    }
    out.push(s);
  };
  switch (kind) {
    case 0: // a star in one stroke
      arc(5, (t) => {
        const a = -Math.PI / 2 + t * 5 * ((4 * Math.PI) / 5);
        return [Math.cos(a) * R, Math.sin(a) * R];
      });
      break;
    case 1: // a spiral
      arc(48, (t) => {
        const a = t * Math.PI * 3.4;
        return [Math.cos(a) * R * t, Math.sin(a) * R * t * 0.9];
      });
      break;
    case 2: // a heart
      arc(36, (t) => {
        const a = t * Math.PI * 2;
        return [((16 * Math.sin(a) ** 3) / 17) * R, (-(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17) * R];
      });
      break;
    case 3: // a sparkle
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const long = k % 2 === 0 ? 1 : 0.6;
        out.push([x + Math.cos(a) * R * 0.3, y + Math.sin(a) * R * 0.3, x + Math.cos(a) * R * long, y + Math.sin(a) * R * long]);
      }
      break;
    case 4: // loops, like a pen being tested
      arc(60, (t) => {
        const u = t * Math.PI * 6;
        return [R * (-1.6 + 3.2 * t) - R * 0.32 * Math.sin(u), -R * 0.38 * Math.cos(u)];
      });
      break;
    default: // a sun
      arc(24, (t) => [Math.cos(t * Math.PI * 2) * R * 0.45, Math.sin(t * Math.PI * 2) * R * 0.45]);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + 0.2;
        out.push([x + Math.cos(a) * R * 0.66, y + Math.sin(a) * R * 0.66, x + Math.cos(a) * R, y + Math.sin(a) * R]);
      }
  }
  return out;
}

const chalk: SystemSpec = {
  // strokes by direction, then dust
  glyphs: ["-", "\\", "|", "/", "*", "·", "~", "'"],
  create(w0, x) {
    const random = rng(x.seed);
    const s0 = x.seed % 6007;
    const H = w0.hero;
    const doodles: Doodle[] = [];
    // strokes, as the cells a piece of chalk crosses, each with how far along the drawing it is
    const make = (strokes: Stroke[], w: World, extra: Omit<Doodle, "c" | "r" | "g" | "f" | "n">): Doodle => {
      let total = 0;
      for (const s of strokes) for (let k = 2; k < s.length; k += 2) total += Math.hypot(s[k] - s[k - 2], s[k + 1] - s[k - 1]);
      const cap = Math.ceil(total / (w.cw * 0.5)) + strokes.length * 2 + 4;
      const c = new Int16Array(cap);
      const r = new Int16Array(cap);
      const g = new Uint8Array(cap);
      const f = new Float32Array(cap);
      let n = 0;
      let run = 0;
      for (const s of strokes) {
        let lc = -1;
        let lr = -1;
        for (let k = 2; k < s.length; k += 2) {
          const x0 = s[k - 2];
          const y0 = s[k - 1];
          const len = Math.hypot(s[k] - x0, s[k + 1] - y0);
          const dir = oriented(Math.atan2(s[k + 1] - y0, s[k] - x0));
          const steps = Math.max(1, Math.ceil(len / (w.cw * 0.5)));
          for (let q = 0; q <= steps; q++) {
            const t = q / steps;
            const cc = Math.floor((x0 + (s[k] - x0) * t) / w.cw);
            const rr = Math.floor((y0 + (s[k + 1] - y0) * t) / w.ch);
            if ((cc === lc && rr === lr) || n >= cap) continue;
            lc = cc;
            lr = rr;
            c[n] = cc;
            r[n] = rr;
            g[n] = dir;
            f[n] = total ? (run + len * t) / total : 1;
            n++;
          }
          run += len;
        }
      }
      return { ...extra, c, r, g, f, n };
    };
    const distAt = (w: World, px: number, py: number) => {
      const c = Math.floor(px / w.cw);
      const r = Math.floor(py / w.ch);
      if (c < 0 || r < 0 || c >= w.cols || r >= w.rows) return -1;
      return w.dist[r * w.cols + c];
    };
    const free = (w: World, px: number, py: number, R: number) => {
      if (px - R < H.x + w.cw * 2 || px + R > H.x + H.w - w.cw * 2 || py - R < H.y + w.ch * 0.5 || py + R > H.y + H.h - w.ch * 0.5) return false;
      const d = distAt(w, px, py);
      if (d < R + w.ch * 0.9) return false;
      if (w.quiet[Math.floor(py / w.ch) * w.cols + Math.floor(px / w.cw)] > 0.25) return false;
      for (const o of doodles) if (o.gone > 1e8 && Math.hypot(o.x - px, o.y - py) < o.R + R + 10) return false;
      // and clear of the underline
      if (w.hasName && px > w.box.c0 * w.cw - R && px < (w.box.c1 + 1) * w.cw + R && py > w.box.r1 * w.ch && py < (w.box.r1 + 3) * w.ch + R) return false;
      return true;
    };
    let last = -1;
    const fresh = (w: World, T: number): Doodle | null => {
      for (let tries = 0; tries < 40; tries++) {
        const R = w.ch * (2.3 + random() * 1.4) * (1 - tries / 50);
        const px = H.x + random() * H.w;
        const py = H.y + random() * H.h;
        if (!free(w, px, py, R)) continue;
        let kind = Math.floor(random() * 7);
        if (kind === last) kind = (kind + 1) % 7;
        // the fiddly ones need room to read
        if (R < w.ch * 2.2 && (kind === 1 || kind === 2 || kind === 4)) kind = kind === 4 ? 3 : 0;
        last = kind;
        const col = kind === 0 ? 3 : random() < 0.3 ? 2 : 1;
        if (kind === 6) {
          // an arrow, aimed at the name
          const dx = w.center.x - px;
          const dy = w.center.y - py;
          const len = Math.hypot(dx, dy) || 1;
          let ex = px;
          let ey = py;
          let k = 0;
          for (; k < 200; k++) {
            ex += (dx / len) * 4;
            ey += (dy / len) * 4;
            const d = distAt(w, ex, ey);
            if (d >= 0 && d < w.ch * 1.3) break;
          }
          const reach = Math.hypot(ex - px, ey - py);
          if (k >= 200 || reach < 40) continue;
          const bendBy = (random() < 0.5 ? -1 : 1) * reach * 0.25;
          const mx = (px + ex) / 2 - (dy / len) * bendBy;
          const my = (py + ey) / 2 + (dx / len) * bendBy;
          const body: Stroke = [];
          for (let q = 0; q <= 20; q++) {
            const t = q / 20;
            body.push((1 - t) ** 2 * px + 2 * (1 - t) * t * mx + t * t * ex, (1 - t) ** 2 * py + 2 * (1 - t) * t * my + t * t * ey);
          }
          const ang = Math.atan2(ey - my, ex - mx);
          const head = 13;
          const strokes = [body, [ex, ey, ex - Math.cos(ang - 0.5) * head, ey - Math.sin(ang - 0.5) * head], [ex, ey, ex - Math.cos(ang + 0.5) * head, ey - Math.sin(ang + 0.5) * head]];
          return make(strokes, w, { x: px, y: py, R: Math.min(60, reach / 2), at: T, dur: 0.9 + reach / 260, gone: 1e9, col, kind: "auto" });
        }
        return make(shapeOf(kind, px, py, R), w, { x: px, y: py, R, at: T, dur: 1 + R / 40, gone: 1e9, col, kind: "auto" });
      }
      return null;
    };
    let version = -1;
    let want = 0;
    let next = 0;
    const plan = (w: World, T: number) => {
      for (let k = doodles.length - 1; k >= 0; k--) if (doodles[k].kind !== "user") doodles.splice(k, 1);
      if (w.hasName) {
        // the underline, and a second, shorter one
        const y = (w.box.r1 + 1.5) * w.ch;
        const x0 = w.box.c0 * w.cw;
        const x1 = (w.box.c1 + 1) * w.cw;
        if (y < H.y + H.h - 2) {
          const under: Stroke = [];
          for (let q = 0; q <= 24; q++) {
            const t = q / 24;
            under.push(x0 + (x1 - x0) * t, y + Math.sin(t * 7 + s0) * 1.5 - t * 3);
          }
          const strokes = [under];
          if (y + w.ch < H.y + H.h - 2) strokes.push([x0 + (x1 - x0) * 0.25, y + w.ch, x1 - (x1 - x0) * 0.08, y + w.ch - 4]);
          doodles.push(make(strokes, w, { x: (x0 + x1) / 2, y, R: 0, at: T + 0.4, dur: 1.1, gone: 1e9, col: 1, kind: "fixed" }));
        }
        // emphasis, off the name's top corner
        const ex = (w.box.c1 + 1.6) * w.cw;
        const ey = (w.box.r0 + 0.2) * w.ch;
        if (ex + 24 < H.x + H.w) {
          const marks = [-1.1, -0.65, -0.2].map((a) => [ex + Math.cos(a) * 6, ey + Math.sin(a) * 6, ex + Math.cos(a) * 22, ey + Math.sin(a) * 22]);
          doodles.push(make(marks, w, { x: ex, y: ey, R: 22, at: T + 1.4, dur: 0.5, gone: 1e9, col: 3, kind: "fixed" }));
        }
      }
      want = Math.max(2, Math.min(8, Math.round((w.cols / 18) * w.motion.density)));
      for (let k = 0; k < want; k++) {
        const d = fresh(w, T + 1.8 + k * 1.1);
        if (d) doodles.push(d);
      }
      next = T + 1.8 + want * 1.1 + 6;
    };
    const BOARD = 0.55;
    return {
      step(w, L, _dt, age) {
        const s = w.motion.speed;
        const T = age * s;
        if (version !== w.version) {
          version = w.version;
          plan(w, T);
        }
        // now and then, one is rubbed out and another drawn somewhere else
        if (T > next) {
          next = T + 7;
          const autos = doodles.filter((d) => d.kind === "auto" && d.gone > 1e8);
          if (autos.length >= want) autos[0].gone = T;
          const d = fresh(w, T + 1);
          if (d) doodles.push(d);
        }
        for (let k = doodles.length - 1; k >= 0; k--) if (T - doodles[k].gone > 7) doodles.splice(k, 1);
        // the board: old dust, half rubbed out
        const hc = heroCells(w);
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            const n = noise(c * 0.05, r * 0.42, s0) * 0.75 + noise(c * 0.2, r * 0.9, s0 + 1) * 0.25;
            if (n < 0.5 || w.hash[i] < 0.3 || w.dist[i] < w.ch) continue;
            put(w, L, c, r, G(w.hash[i] > 0.85 ? 6 : 5), (n - 0.5) * BOARD * room(w, i), 0);
          }
        }
        for (const d of doodles) {
          const p = (T - d.at) / d.dur;
          if (p <= 0) continue;
          const rub = d.gone < 1e8 ? T - d.gone : -1;
          // rubbed out: it fades to a ghost, then the ghost goes too
          const fade = rub < 0 ? 1 : rub < 0.8 ? 1 - rub / 0.8 : 0;
          const ghost = rub < 0 ? 0 : 0.1 * (1 - smooth(1, 7, rub));
          for (let k = 0; k < d.n; k++) {
            if (d.f[k] > p) break;
            const c = d.c[k];
            const r = d.r[k];
            if (c < 0 || r < 0 || c >= w.cols || r >= w.rows) continue;
            const i = r * w.cols + c;
            const grain = hash2(c, r, s0 + k);
            if (grain < 0.08) continue;
            const tip = p < 1 && d.f[k] > p - 0.05 ? 0.25 : 0;
            const a = Math.max(fade * (0.5 + 0.4 * grain + tip), ghost) * room(w, i);
            put(w, L, c, r, G(d.g[k]), a, fade > 0 ? d.col : 0);
          }
        }
        sculpt(w, L, { color: 1, alpha: (_c, _r, i) => 0.82 + 0.18 * w.hash[i], odd: x.odd });
      },
      touch(w, tx, ty, age) {
        const T = age * w.motion.speed;
        const users = doodles.filter((d) => d.kind === "user");
        if (users.length >= 6) doodles.splice(doodles.indexOf(users[0]), 1);
        const kind = [0, 3, 2, 1, 4, 0][Math.floor(random() * 6)];
        const R = w.ch * (1.6 + random() * 0.8);
        doodles.push(make(shapeOf(kind, tx, ty, R), w, { x: tx, y: ty, R, at: T, dur: 0.5, gone: 1e9, col: random() < 0.5 ? 3 : 2, kind: "user" }));
      },
    };
  },
};

// ───────── mosaic: tesserae laid in rows that follow the name ─────────

const mosaic: SystemSpec = {
  // tesserae: square, small, laid flat, laid upright, on point; and grout
  glyphs: ["■", "▪", "▬", "▮", "◆", "·"],
  create(w0, x) {
    const s0 = x.seed % 3001;
    const n = w0.cols * w0.rows;
    const ring = new Int16Array(n);
    const shape = new Uint8Array(n);
    const RIPPLES = 4;
    const rx = new Float32Array(RIPPLES);
    const ry = new Float32Array(RIPPLES);
    const rat = new Float32Array(RIPPLES).fill(-99);
    let next = 0;
    let version = -1;
    // rows of tiles follow the name (the andamento) for a few rings, then settle into a plain grid
    const lay = (w: World) => {
      const { cols, rows, dist } = w;
      const W = 15;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const k = Math.floor((dist[i] - 1) / W);
          ring[i] = k < 0 ? -1 : k;
          if (k >= 6) {
            shape[i] = w.hash[i] < 0.22 ? 1 : 0;
            continue;
          }
          const gx = (dist[Math.min(i + 1, r * cols + cols - 1)] - dist[Math.max(i - 1, r * cols)]) / w.cw;
          const gy = (dist[Math.min(i + cols, n - 1)] - dist[Math.max(i - cols, 0)]) / w.ch;
          const o = oriented(Math.atan2(gy, gx) + Math.PI / 2);
          shape[i] = o === 2 ? 3 : o === 0 && w.hash[i] < 0.3 ? 2 : o !== 0 && w.hash[i] < 0.35 ? 4 : 0;
        }
      }
    };
    return {
      step(w, L, _dt, age) {
        if (version !== w.version) {
          version = w.version;
          lay(w);
        }
        const s = w.motion.speed;
        const T = age * s;
        const hc = heroCells(w);
        // the opening: tiles set from the name outwards
        const laid = (age - 0.2) * s * 140;
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            const k = ring[i];
            if (k <= 1) continue;
            if (w.dist[i] > laid) continue;
            // gaps in a row of tiles, where one ends and the next begins
            if (hash2(c, k, s0) < (k >= 6 ? 0.07 : 0.12)) continue;
            const x = (c + 0.5) * w.cw;
            const y = (r + 0.5) * w.ch;
            const h = w.hash[i];
            const light = 0.5 + 0.17 * Math.sin(c * 0.31 + r * 0.73 - T * 1.1 + h * 5) + 0.13 * Math.sin((x * 0.6 + y * 0.8) * 0.012 - T * 0.5);
            let g = shape[i];
            let col: number;
            let a: number;
            if (k === 2) {
              col = 1;
              a = 0.5 + 0.4 * light;
            } else if (k === 3) {
              col = 0;
              a = 0.7;
            } else if (k === 4) {
              col = 1;
              a = 0.3 + 0.35 * light;
            } else {
              // colour fields, slowly shifting, their borders dithered
              const f = noise(c * 0.05 + T * 0.018, r * 0.13 - T * 0.009, s0) + (h - 0.5) * 0.12;
              col = f > 0.56 ? 1 : 2;
              a = (col === 1 ? 0.22 : 0.2) + 0.36 * light;
              if (h > 0.965) {
                col = 3;
                a = 0.35 + 0.55 * Math.max(0, Math.sin(T * 1.4 + h * 60));
              }
            }
            // a ripple lifts the tiles it passes, and they catch the light
            for (let q = 0; q < RIPPLES; q++) {
              const e = age - rat[q];
              if (e < 0 || e > 2.4) continue;
              const front = Math.abs(Math.hypot(x - rx[q], (y - ry[q]) * 1.2) - e * 260);
              if (front > 22) continue;
              const lift = (1 - front / 22) * (1 - e / 2.4);
              a = Math.max(a, 0.5 + 0.5 * lift);
              if (lift > 0.35) {
                g = 1;
                col = 3;
              }
            }
            put(w, L, c, r, G(g), a * room(w, i), col);
          }
        }
        sculpt(w, L, { color: 3, alpha: 1, odd: x.odd });
      },
      touch(_w, tx, ty, age) {
        rx[next] = tx;
        ry[next] = ty;
        rat[next] = age;
        next = (next + 1) % RIPPLES;
      },
    };
  },
};

// ───────── stained glass: a rose window behind the name, the light moving across it ─────────

const stainedglass: SystemSpec = {
  // glass, thin to dense; the lead between the panes; a glint
  glyphs: ["░", "▒", "▓", "✦", "─", "╲", "│", "╱", "┼", "╳"],
  create(w0, x) {
    const s0 = x.seed % 2111;
    const n = w0.cols * w0.rows;
    /** Which pane a cell is glass of, or -1 for lead. */
    const pane = new Int32Array(n);
    /** For lead, the glyph that runs along it. */
    const came = new Int8Array(n);
    const slot = new Uint8Array(n);
    const base = new Float32Array(n);
    const mirror = new Map<number, number>();
    const EDGES = [0, 0.34, 0.6, 0.82, 1, 1.12];
    const SECTORS = [1, 8, 16, 16, 32];
    const COLOURS = [[2], [1, 2], [2, 1], [1, 2, 2, 1], [3, 2]];
    const LIT = 6;
    const litPane = new Int32Array(LIT).fill(-1);
    const litAt = new Float32Array(LIT).fill(-99);
    const tx0 = new Float32Array(LIT);
    const ty0 = new Float32Array(LIT);
    let nextLit = 0;
    let version = -1;
    const lead = (w: World) => {
      const { cols, rows, cw, ch, hero: H } = w;
      const cx = w.center.x;
      const cy = w.center.y;
      const Rx = Math.max(H.w * 0.44, (w.box.c1 - w.box.c0 + 1) * cw * 0.62);
      const Ry = H.h * 0.62;
      mirror.clear();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const px = (c + 0.5) * cw;
          const py = (r + 0.5) * ch;
          const X = (px - cx) / Rx;
          const Y = (py - cy) / Ry;
          const rho = Math.hypot(X, Y) || 1e-6;
          const th = Math.atan2(Y, X);
          came[i] = -1;
          if (rho >= EDGES[EDGES.length - 1]) {
            // quarries: a diamond lattice of plain glass outside the rose
            const P = 52;
            const u = (px + py * 1.4) / P;
            const v = (px - py * 1.4) / P;
            const thr = 0.5 * (cw * 0.81 + ch * 0.58) / P * 1.05;
            const onU = Math.abs(u - Math.round(u)) < thr;
            const onV = Math.abs(v - Math.round(v)) < thr;
            pane[i] = onU || onV ? -1 : 5000 + Math.floor(u) * 131 + Math.floor(v);
            if (onU || onV) came[i] = onU && onV ? 9 : onU ? 7 : 5;
            slot[i] = 0;
            base[i] = 0.2 + 0.1 * hash2(Math.floor(u), Math.floor(v), s0);
            continue;
          }
          let band = 0;
          while (rho >= EDGES[band + 1]) band++;
          // how far from the nearest ring of lead, in pixels, against how much a cell spans across it
          const gx = X / Rx / rho;
          const gy = Y / Ry / rho;
          const g = Math.hypot(gx, gy);
          const thrR = 0.5 * ((Math.abs(gx) / g) * cw + (Math.abs(gy) / g) * ch);
          const toRing = Math.min(rho - EDGES[band], EDGES[band + 1] - rho) / g;
          const N = SECTORS[band];
          const turn = band % 2 ? 0 : Math.PI / N;
          const a = ((th + turn) / (Math.PI * 2)) * N;
          const sector = ((Math.floor(a) % N) + N) % N;
          const onRing = toRing < thrR && band > 0;
          let onSpoke = false;
          if (N > 1) {
            const along = Math.hypot(Rx * rho * Math.sin(th), Ry * rho * Math.cos(th));
            const nx = Math.abs(Ry * Math.sin(th));
            const ny = Math.abs(Rx * Math.cos(th));
            const nn = Math.hypot(nx, ny) || 1;
            const thrS = 0.5 * ((nx / nn) * cw + (ny / nn) * ch);
            onSpoke = (Math.abs(a - Math.round(a)) / N) * Math.PI * 2 * along < thrS;
          }
          const id = 1000 + band * 100 + sector;
          pane[i] = onRing || onSpoke ? -1 : id;
          if (onRing && onSpoke) came[i] = 8;
          else if (onRing) came[i] = 4 + oriented(Math.atan2(gy, gx) + Math.PI / 2);
          else if (onSpoke) came[i] = 4 + oriented(Math.atan2(Ry * Math.sin(th), Rx * Math.cos(th)));
          const cs = COLOURS[band];
          slot[i] = cs[sector % cs.length];
          base[i] = 0.34 + 0.16 * hash2(band, sector % 4, s0);
          // its mirror across the window's upright axis
          const ma = ((Math.PI - th + turn) / (Math.PI * 2)) * N;
          mirror.set(id, 1000 + band * 100 + (((Math.floor(ma) % N) + N) % N));
        }
      }
    };
    return {
      step(w, L, _dt, age) {
        if (version !== w.version) {
          version = w.version;
          lead(w);
        }
        const s = w.motion.speed;
        const T = age * s;
        const hc = heroCells(w);
        // the sun moving across the window
        const sweep = w.w + w.h;
        const pos = (((T * 0.05 + 0.4) % 1.5) - 0.25) * sweep;
        const beamW = w.w * 0.18;
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            const clear = smooth(w.cw * 1.1, w.ch * 2.4, w.dist[i]) * room(w, i);
            if (clear <= 0.02) continue;
            const proj = (c + 0.5) * w.cw * 0.86 + (r + 0.5) * w.ch * 0.5;
            const beam = Math.exp(-(((proj - pos) / beamW) ** 2));
            const id = pane[i];
            if (id < 0) {
              if (came[i] >= 0) put(w, L, c, r, G(came[i]), (0.3 + 0.25 * beam) * clear, 0);
              continue;
            }
            let b = base[i] + 0.55 * beam + 0.05 * Math.sin(T * 0.6 + (id % 97));
            let flash = false;
            for (let q = 0; q < LIT; q++) {
              if (litPane[q] < 0) continue;
              const isMirror = litPane[q] !== id && mirror.get(litPane[q]) === id;
              if (id !== litPane[q] && !isMirror) continue;
              const e = age - litAt[q] - (isMirror ? 0.3 : 0);
              if (e < 0) continue;
              b = Math.max(b, 1.2 * Math.exp(-e * 0.4));
              if (e < 0.5) flash = true;
            }
            const g = b < 0.42 ? 0 : b < 0.78 ? 1 : 2;
            const col = flash ? 3 : id >= 5000 ? (b > 0.62 ? 3 : 0) : slot[i];
            put(w, L, c, r, G(g), clamp(0.24 + 0.52 * b, 0, 0.92) * clear, col);
          }
        }
        for (let q = 0; q < LIT; q++) {
          const e = age - litAt[q];
          if (e < 0 || e > 1.2) continue;
          putPx(w, L, tx0[q], ty0[q], G(3), 1 - e / 1.2, 3);
        }
        sculpt(w, L, { color: 3, alpha: 1, odd: x.odd });
      },
      touch(w, tx, ty, age) {
        const c = Math.floor(tx / w.cw);
        const r = Math.floor(ty / w.ch);
        if (c < 0 || r < 0 || c >= w.cols || r >= w.rows) return;
        // the nearest pane to the tap, should it land on lead
        let id = -1;
        for (let k = 0; k < 9 && id < 0; k++) {
          const cc = c + [0, 1, -1, 0, 0, 2, -2, 1, -1][k];
          const rr = r + [0, 0, 0, 1, -1, 0, 0, 1, -1][k];
          if (cc >= 0 && rr >= 0 && cc < w.cols && rr < w.rows) id = pane[rr * w.cols + cc];
        }
        litPane[nextLit] = id;
        litAt[nextLit] = age;
        tx0[nextLit] = tx;
        ty0[nextLit] = ty;
        nextLit = (nextLit + 1) % LIT;
      },
    };
  },
};

// ───────── paper cut: a shadow box, sheets with scalloped windows round the name ─────────

const papercut: SystemSpec = {
  // paper, thick to thin; holes pricked in the front sheet
  glyphs: ["█", "▓", "▒", "✦", "✶", "☾", "·"],
  create(_w, x) {
    const random = rng(x.seed);
    // sheets, back to front, each with a scalloped window cut round the name; the name is at the back
    const N = 4;
    const sheets = Array.from({ length: N }, (_, n) => ({
      slot: n % 2 ? 1 : 2,
      alpha: 0.2 + n * 0.09,
      depth: (n + 1) / N,
      scallops: 0,
      ph: random(),
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
    }));
    const P = 3;
    let ax0 = 0;
    let ay0 = 0;
    let sx = 0;
    let sy = 0;
    let version = -1;
    const size = (w: World) => {
      const H = w.hero;
      const hw = w.hasName ? ((w.box.c1 - w.box.c0 + 1) * w.cw) / 2 : H.w * 0.2;
      const hh = w.hasName ? ((w.box.r1 - w.box.r0 + 1) * w.ch) / 2 : H.h * 0.15;
      ax0 = hw * 1.08 + w.cw * 2;
      ay0 = hh * 1.08 + w.ch * 0.8;
      // the front sheet's window reaches most of the way to the edges
      sx = Math.max(w.cw * 1.5, (H.w * 0.5 - ax0) / (N - 0.4));
      sy = Math.max(w.ch * 0.9, (H.h * 0.5 - ay0) / (N - 0.6));
      sheets.forEach((sh, n) => {
        const perimeter = 2 * Math.PI * Math.sqrt(((ax0 + sx * n) ** 2 + (ay0 + sy * n) ** 2) / 2);
        sh.scallops = Math.max(6, Math.round(perimeter / (64 + n * 14)));
      });
      // holes pricked through the front sheet: a few stars and a moon
      holes = 0;
      const pick = rng(x.seed + 5);
      for (let tries = 0; tries < 300 && holes < HOLES; tries++) {
        const px = H.x + pick() * H.w;
        const py = H.y + pick() * H.h;
        if (past(N - 2, px, py, w.center.x, w.center.y) < w.ch * 1.2 || py < H.y + w.ch * 0.5 || py > H.y + H.h - w.ch * 0.5) continue;
        if (holes && Math.hypot(px - hx[holes - 1], py - hy[holes - 1]) < 60) continue;
        hx[holes] = px;
        hy[holes] = py;
        holes++;
      }
    };
    const HOLES = 7;
    const hx = new Float32Array(HOLES);
    const hy = new Float32Array(HOLES);
    let holes = 0;
    /** For a point, how far past a sheet's window edge it is, in pixels (negative: inside the window). */
    const past = (n: number, px: number, py: number, cx: number, cy: number) => {
      const sh = sheets[n];
      const ax = ax0 + sx * n;
      const ay = ay0 + sy * n;
      const X = Math.abs(px - cx - sh.ox) / ax;
      const Y = Math.abs(py - cy - sh.oy) / ay;
      const Xp = X ** P;
      const Yp = Y ** P;
      const rho = Math.pow(Xp + Yp, 1 / P) || 1e-6;
      const wx = Xp / (Xp + Yp || 1);
      // the scallops: little arches bitten into the window's edge
      const th = Math.atan2((py - cy - sh.oy) / ay, (px - cx - sh.ox) / ax);
      const u = ((((th / (Math.PI * 2)) * sh.scallops + sh.ph) % 1) + 1) % 1;
      const q = u * 2 - 1;
      const edge = 1 + 0.1 * Math.sqrt(1 - q * q);
      return (rho - edge) * (wx * ax + (1 - wx) * ay);
    };
    return {
      step(w, L, dt, age) {
        if (version !== w.version) {
          version = w.version;
          size(w);
        }
        const s = w.motion.speed;
        const T = age * s;
        const hc = heroCells(w);
        // springs: the sheets drift, follow the pointer a little, and settle after a nudge; nearer sheets move more
        const lx = w.pointer.on ? (w.pointer.x - w.center.x) / w.w : 0;
        const ly = w.pointer.on ? (w.pointer.y - w.center.y) / w.h : 0;
        const k = Math.min(dt, 0.05);
        for (const sh of sheets) {
          const tx = (Math.sin(T * 0.21 + sh.ph * 6) * 5 - lx * 40) * sh.depth;
          const ty = (Math.cos(T * 0.17 + sh.ph * 6) * 3 - ly * 24) * sh.depth;
          sh.vx += ((tx - sh.ox) * 26 - sh.vx * 4.4) * k;
          sh.vy += ((ty - sh.oy) * 26 - sh.vy * 4.4) * k;
          sh.ox += sh.vx * k;
          sh.oy += sh.vy * k;
        }
        const cx = w.center.x;
        const cy = w.center.y;
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            if (w.dist[i] < w.cw * 1.2) continue;
            const px = (c + 0.5) * w.cw;
            const py = (r + 0.5) * w.ch;
            // the nearest sheet that covers this cell
            let front = -1;
            let d = 0;
            for (let n = N - 1; n >= 0; n--) {
              d = past(n, px, py, cx, cy);
              if (d > 0) {
                front = n;
                break;
              }
            }
            if (front < 0) continue;
            const sh = sheets[front];
            const fiber = 0.05 * (w.hash[i] - 0.5);
            let a = sh.alpha + fiber;
            let g = 0;
            if (d < w.cw * 1.1) {
              // the cut edge catches the light
              a += 0.22;
              g = 1;
            } else if (front + 1 < N) {
              // in the shadow of the sheet in front, just inside its window
              const gap = -past(front + 1, px, py, cx, cy);
              if (gap < w.ch * 1.3) {
                a *= 0.35 + 0.4 * (gap / (w.ch * 1.3));
                g = 2;
              }
            }
            put(w, L, c, r, G(g), a * room(w, i), sh.slot);
          }
        }
        // light through holes pricked in the front sheets
        const fs = sheets[N - 2];
        for (let h = 0; h < holes; h++) {
          const px = hx[h] + fs.ox;
          const py = hy[h] + fs.oy;
          const tw = 0.7 + 0.3 * Math.sin(T * 1.1 + h * 2.3);
          const c = Math.floor(px / w.cw);
          const r = Math.floor(py / w.ch);
          if (c < 0 || r < 0 || c >= w.cols || r >= w.rows) continue;
          put(w, L, c, r, G(h === 0 ? 5 : h % 3 ? 3 : 4), tw * room(w, r * w.cols + c), 3);
        }
        sculpt(w, L, { color: 3, alpha: 1, odd: x.odd });
      },
      touch(w, tx, ty) {
        const dx = Math.sign(w.center.x - tx) || 1;
        const dy = Math.sign(w.center.y - ty) || 1;
        for (const sh of sheets) {
          sh.vx += dx * 300 * sh.depth;
          sh.vy += dy * 140 * sh.depth;
        }
      },
    };
  },
};

// ───────── doily: crocheted lace, the name set down in the middle of it ─────────

/** A round of lace: where it lies (as a share of the doily's radius), its stitch, how many repeats round, and when it was made. */
interface Round {
  a: number;
  b: number;
  stitch: number;
  n: number;
  at: number;
}

const CHAIN = 0;
const SPOKES = 1;
const PETALS = 2;
const MESH = 3;
const ARCHES = 4;

const doily: SystemSpec = {
  // chain, thread, picots, rosettes, crossings
  glyphs: ["◦", "·", "°", "✿", "×", "∙", "○"],
  create(_w, x) {
    const random = rng(x.seed);
    let RHO = new Float32Array(0);
    let TH = new Float32Array(0);
    /** How much of the doily's radius, and of a turn, one cell spans. */
    let SPAN = new Float32Array(0);
    let TURN = new Float32Array(0);
    let reach = 1.4;
    const rounds: Round[] = [];
    // what comes after what, going outwards
    const ORDER = [SPOKES, CHAIN, PETALS, CHAIN, MESH, CHAIN, ARCHES];
    const WIDTH = [0, 0.16, 0.18, 0.15, 0.12];
    const REPEATS = [0, 32, 16, 24, 24];
    let next = 0;
    let edge = 0.3;
    const crochet = (at: number) => {
      const stitch = ORDER[next % ORDER.length];
      next++;
      if (stitch === CHAIN) {
        rounds.push({ a: edge, b: edge, stitch, n: Math.round(edge * 90), at });
        return;
      }
      const b = edge + WIDTH[stitch];
      rounds.push({ a: edge, b, stitch, n: REPEATS[stitch], at });
      edge = b;
      // every open round is closed by a chain, except the scalloped edge
      if (stitch !== ARCHES) {
        rounds.push({ a: edge, b: edge, stitch: CHAIN, n: Math.round(edge * 90), at: at + 0.5 });
        if (ORDER[next % ORDER.length] === CHAIN) next++;
      }
    };
    rounds.push({ a: 0.3, b: 0.3, stitch: CHAIN, n: 28, at: 0.2 });
    for (let k = 0; k < 4; k++) crochet(0.6 + k * 0.9);
    let version = -1;
    const measure = (w: World) => {
      const { cols, rows, cw, ch, hero: H } = w;
      const n = cols * rows;
      RHO = new Float32Array(n);
      TH = new Float32Array(n);
      SPAN = new Float32Array(n);
      TURN = new Float32Array(n);
      const Rx = H.w * 0.47;
      const Ry = H.h * 0.56;
      reach = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const X = ((c + 0.5) * cw - w.center.x) / Rx;
          const Y = ((r + 0.5) * ch - w.center.y) / Ry;
          const rho = Math.hypot(X, Y) || 1e-6;
          RHO[i] = rho;
          TH[i] = Math.atan2(Y, X);
          SPAN[i] = (Math.abs(X / rho) * cw) / Rx + (Math.abs(Y / rho) * ch) / Ry;
          TURN[i] = ((Math.abs(Y / rho) * cw) / Rx + (Math.abs(X / rho) * ch) / Ry) / rho / (Math.PI * 2);
          if (rho > reach) reach = rho;
        }
      }
    };
    const frac = (v: number) => v - Math.floor(v);
    return {
      step(w, L, _dt, age) {
        if (version !== w.version) {
          version = w.version;
          measure(w);
        }
        const s = w.motion.speed;
        const T = age * s;
        const hc = heroCells(w);
        const spin = T * 0.015;
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            const clear = smooth(w.cw, w.ch * 1.6, w.dist[i]) * room(w, i);
            if (clear <= 0.02) continue;
            const rho = RHO[i];
            const span = SPAN[i] * 0.55;
            const th = TH[i] + spin;
            const turn = frac(th / (Math.PI * 2));
            let g = -1;
            let a = 0;
            let col = 1;
            for (let k = 0; k < rounds.length && g < 0; k++) {
              const R = rounds[k];
              if (rho < R.a - span || rho > R.b + span + (R.stitch === ARCHES ? 0.09 : 0)) continue;
              // crocheted round and round, a round at a time
              if ((T - R.at) / 1.1 < frac(turn + 0.25)) continue;
              const f = frac(turn * R.n);
              const tolF = TURN[i] * R.n * 0.55;
              const u = (rho - R.a) / Math.max(1e-6, R.b - R.a);
              const tolU = span / Math.max(1e-6, R.b - R.a);
              const tint = k % 2 ? 2 : 1;
              switch (R.stitch) {
                case CHAIN:
                  if (Math.abs(rho - R.a) < span) {
                    g = 0;
                    a = 0.85;
                    col = 1;
                  }
                  break;
                case SPOKES:
                  // bars straight out, a rosette halfway along every other one
                  if (Math.min(f, 1 - f) < tolF) {
                    const half = Math.abs(u - 0.5) < tolU && Math.floor(turn * R.n) % 2 === 0;
                    g = half ? 3 : 1;
                    a = half ? 0.95 : 0.75;
                    col = half ? 3 : tint;
                  }
                  break;
                case PETALS: {
                  // each petal a loop: two arcs meeting at the tip, a picot there
                  const side = Math.sin(Math.PI * f);
                  if (Math.abs(u - side) < tolU) {
                    const tip = Math.abs(f - 0.5) < tolF * 1.5;
                    g = tip ? 2 : 0;
                    a = 0.85;
                    col = tip ? 3 : tint;
                  } else if (u < side * 0.7 && Math.abs(f - 0.5) < tolF) {
                    g = 5;
                    a = 0.55;
                    col = tint;
                  }
                  break;
                }
                case MESH: {
                  // two families of threads crossing on the diagonal
                  const d1 = Math.min(frac(f + u), 1 - frac(f + u));
                  const d2 = Math.min(frac(f - u), 1 - frac(f - u));
                  const tol = Math.max(tolF, tolU) * 0.6;
                  const t1 = d1 < tol;
                  const t2 = d2 < tol;
                  if (t1 && t2) {
                    g = 4;
                    a = 0.8;
                    col = tint;
                  } else if (t1 || t2) {
                    g = 1;
                    a = 0.65;
                    col = tint;
                  }
                  break;
                }
                default: {
                  // the scalloped edge: arches with a picot at each top
                  const top = R.b + 0.09 * Math.sin(Math.PI * f) - (R.b - R.a) * 0.4;
                  if (Math.abs(rho - top) < span) {
                    const peak = Math.abs(f - 0.5) < tolF;
                    g = peak ? 2 : 6;
                    a = 0.85;
                    col = peak ? 3 : tint;
                  } else if (rho < top && rho > R.a && Math.min(f, 1 - f) < tolF) {
                    g = 1;
                    a = 0.6;
                    col = tint;
                  }
                }
              }
            }
            if (g < 0) continue;
            const shimmer = 0.82 + 0.18 * Math.sin(th * 3 - T * 0.5 + rho * 8);
            put(w, L, c, r, G(g), a * shimmer * clear, col);
          }
        }
        sculpt(w, L, { color: (c, r) => (Math.sin(c * 0.08 - r * 0.2 + T * 0.4) > 0.72 ? 3 : 1), alpha: 1, odd: x.odd });
      },
      touch(w, _tx, _ty, age) {
        const T = age * w.motion.speed;
        if (edge + 0.2 < reach) crochet(T);
        else {
          // no room left: the outermost round is undone and crocheted again in another stitch
          const last = rounds.pop()!;
          while (rounds.length && rounds[rounds.length - 1].a >= last.a && rounds[rounds.length - 1].stitch === CHAIN) rounds.pop();
          edge = last.a;
          next += Math.floor(random() * 3);
          crochet(T);
        }
      },
    };
  },
};

// ───────── marbling: suminagashi, ink and water dropped in rings ─────────

const marble: SystemSpec = {
  // the ink's line, round the rings; a faint wash
  glyphs: ["─", "│", "╭", "╮", "╰", "╯", "·", "∙"],
  create(w0, x) {
    const random = rng(x.seed);
    const H = w0.hero;
    const MAX = 48;
    const WATER = 9;
    // drops, oldest first: where, how big, when, and which ink (WATER is clear)
    const dx = new Float32Array(MAX);
    const dy = new Float32Array(MAX);
    const dR = new Float32Array(MAX);
    const dat = new Float32Array(MAX);
    const dcol = new Uint8Array(MAX);
    let count = 0;
    const drop = (px: number, py: number, R: number, at: number, col: number) => {
      if (count >= MAX) {
        // the oldest rings have long since drifted out of sight
        dx.copyWithin(0, 1);
        dy.copyWithin(0, 1);
        dR.copyWithin(0, 1);
        dat.copyWithin(0, 1);
        dcol.copyWithin(0, 1);
        count--;
      }
      // kept in order of time
      let k = count;
      while (k > 0 && dat[k - 1] > at) {
        dx[k] = dx[k - 1];
        dy[k] = dy[k - 1];
        dR[k] = dR[k - 1];
        dat[k] = dat[k - 1];
        dcol[k] = dcol[k - 1];
        k--;
      }
      dx[k] = px;
      dy[k] = py;
      dR[k] = R;
      dat[k] = at;
      dcol[k] = col;
      count++;
    };
    // where the brush touches the water: beside the name, above it and below it
    const spots: [number, number][] = [];
    {
      const bx0 = w0.box.c0 * w0.cw;
      const bx1 = (w0.box.c1 + 1) * w0.cw;
      const by0 = w0.box.r0 * w0.ch;
      const by1 = (w0.box.r1 + 1) * w0.ch;
      const mid = (bx0 + bx1) / 2;
      const jitter = () => (random() - 0.5) * 0.3;
      const candidates: [number, number][] = [
        [(H.x + bx0) / 2, w0.center.y + H.h * jitter()],
        [(bx1 + H.x + H.w) / 2, w0.center.y + H.h * jitter()],
        [mid - (bx1 - bx0) * (0.2 + random() * 0.15), (H.y + by0) / 2],
        [mid + (bx1 - bx0) * (0.2 + random() * 0.15), (by1 + H.y + H.h) / 2],
      ];
      for (const [px, py] of candidates) {
        const room = Math.min(px - H.x, H.x + H.w - px);
        if (room > w0.cw * 3 && py > H.y && py < H.y + H.h) spots.push([px, py]);
      }
      if (!spots.length || !w0.hasName) spots.splice(0, spots.length, [H.x + H.w * 0.3, H.y + H.h * 0.35], [H.x + H.w * 0.7, H.y + H.h * 0.65]);
    }
    const rounds = Math.floor(MAX / 2 / spots.length) - 1;
    // one drop's size, by the size of the tray
    const unit = clamp(Math.sqrt(H.w * H.h) / 26, 10, 22);
    spots.forEach(([px, py], k) => {
      for (let j = 0; j < rounds * 2; j++) drop(px, py, unit * (j % 2 ? 0.35 + random() * 0.2 : 0.8 + random() * 0.5), 0.2 + k * 0.4 + j * 0.16, j % 2 ? WATER : [1, 2, 0][(j >> 1) % 3]);
    });
    const vx = H.x + H.w * (0.25 + random() * 0.5);
    const vy = H.y + H.h * (0.3 + random() * 0.4);
    let next = 0;
    let turn = 0;
    // the water is worked out every other frame (it moves slowly), or every frame while a drop is still spreading
    let cg = new Int16Array(0);
    let ca = new Float32Array(0);
    let cc = new Uint8Array(0);
    let tick = 0;
    let seen = -1;
    /** How far each drop's push reaches: rings keep their width nearby, and thin out further away. */
    const REACH = 150;
    return {
      step(w, L, _dt, age) {
        const s = w.motion.speed;
        const T = age * s;
        // now and then another pair of drops at one of the spots, pushing every ring outwards
        if (T > 7 && T > next) {
          next = T + 7;
          const [px, py] = spots[turn++ % spots.length];
          drop(px, py, unit * (0.8 + random() * 0.5), T, [1, 2, 0][turn % 3]);
          drop(px, py, unit * 0.4, T + 0.6, WATER);
        }
        const hc = heroCells(w);
        const n = w.cols * w.rows;
        let spreading = false;
        for (let k = 0; k < count && !spreading; k++) spreading = T - dat[k] > -0.05 && T - dat[k] < 0.6;
        const stale = cg.length !== n || seen !== w.version || spreading || tick++ % 2 === 0;
        if (cg.length !== n) {
          cg = new Int16Array(n);
          ca = new Float32Array(n);
          cc = new Uint8Array(n);
        }
        seen = w.version;
        if (stale) cg.fill(-1);
        // the name floats in its own clear water
        const hx = ((w.box.c1 - w.box.c0 + 1) * w.cw) / 2 + w.cw * 3;
        const hy = ((w.box.r1 - w.box.r0 + 1) * w.ch) / 2 + w.ch;
        const ky = hx / hy;
        const cx = w.center.x;
        const cy = w.center.y;
        const swirl = 0.6 * Math.sin(T * 0.09);
        for (let r = hc.r0; r <= hc.r1 && stale; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            const clear = smooth(w.ch * 0.6, w.ch * 1.6, w.dist[i]) * room(w, i);
            if (clear <= 0.02) continue;
            let x0 = (c + 0.5) * w.cw;
            let y0 = (r + 0.5) * w.ch;
            // the water moves: a slow current and a gentle eddy
            x0 += 8 * Math.sin(y0 / 60 + T * 0.3);
            y0 += 5 * Math.sin(x0 / 75 - T * 0.24);
            const ex = x0 - vx;
            const ey = y0 - vy;
            const q = (ex * ex + ey * ey) / (2 * 120 * 120);
            if (q < 4) {
              const twist = swirl * Math.exp(-q);
              const cs = Math.cos(twist);
              const sn = Math.sin(twist);
              x0 = vx + ex * cs - ey * sn;
              y0 = vy + ex * sn + ey * cs;
            }
            let px = x0;
            let py = y0;
            // how much the water here has been stretched since: thin rings far out
            let J = 1;
            if (w.hasName) {
              // pushed aside by the clear water round the name
              const sx = px - cx;
              const sy = (py - cy) * ky;
              const rho = Math.hypot(sx, sy);
              if (rho < hx) continue;
              const bulge = hx * 0.85 * Math.exp(-(rho - hx) / 70);
              J *= 1 + bulge / 70;
              const back = (rho - bulge) / rho;
              px = cx + sx * back;
              py = cy + (sy * back) / ky;
            }
            // then every drop, newest first, back to where this water was before it fell
            let hit = -1;
            let nx = 0;
            let ny = 0;
            for (let k = count - 1; k >= 0; k--) {
              const e = T - dat[k];
              if (e <= 0) continue;
              const R = e < 0.5 ? dR[k] * easeOut(e * 2) : dR[k];
              const sx = px - dx[k];
              const sy = py - dy[k];
              const rho = Math.hypot(sx, sy) || 1e-6;
              if (rho < R) {
                hit = k;
                nx = sx;
                ny = sy;
                break;
              }
              const out = rho - R;
              if (out > REACH * 6) continue;
              const pushed = R * Math.exp(-out / REACH);
              const back = (rho - pushed) / rho;
              J *= 1 + pushed / REACH;
              px = dx[k] + sx * back;
              py = dy[k] + sy * back;
            }
            if (hit < 0) continue;
            const col = dcol[hit];
            if (col === WATER) continue;
            // the ink's edge is a line; inside it, a faint wash
            const R = T - dat[hit] < 0.5 ? dR[hit] * easeOut((T - dat[hit]) * 2) : dR[hit];
            const rho = Math.hypot(nx, ny) || 1e-6;
            const across = ((Math.abs(nx) / rho) * w.cw + (Math.abs(ny) / rho) * w.ch);
            // the oldest rings fade before they're let go
            const old = count > MAX - 6 ? Math.min(1, (hit + 1) / 5) : 1;
            const a = (col === 3 ? 1 : col === 1 ? 0.78 : col === 2 ? 0.6 : 0.7) * (0.85 + 0.15 * w.hash[i]) * old;
            if ((R - rho) / J < across) {
              const o = oriented(Math.atan2(ny, nx) + Math.PI / 2);
              cg[i] = G(o === 0 ? 0 : o === 2 ? 1 : ny < 0 ? (nx < 0 ? 2 : 3) : nx < 0 ? 4 : 5);
              ca[i] = a * clear;
              cc[i] = col;
            } else if (w.hash[i] < 0.4) {
              cg[i] = G(w.hash[i] < 0.1 ? 7 : 6);
              ca[i] = a * 0.3 * clear;
              cc[i] = col;
            }
          }
        }
        for (let i = 0; i < n; i++) if (cg[i] >= 0) put(w, L, i % w.cols, Math.floor(i / w.cols), cg[i], ca[i], cc[i]);
        sculpt(w, L, { color: 2, alpha: 1, odd: x.odd });
      },
      touch(w, tx, ty, age) {
        const T = age * w.motion.speed;
        drop(tx, ty, 22, T, 3);
        drop(tx, ty, 8, T + 0.3, WATER);
        drop(tx, ty, 18, T + 0.45, 1);
        drop(tx, ty, 8, T + 0.75, WATER);
      },
    };
  },
};


export const CRAFT: Record<"typewriter" | "halftone" | "crossstitch" | "neon" | "chalk" | "mosaic" | "stainedglass" | "papercut" | "doily" | "marble", Piece> = {
  typewriter: {
    name: "Carriage return",
    touch: "tap to strike a key",
    light: { bg: "#0b0b0e", ink: "#55566a", a: "#efe6d3", b: "#e0574c", c: "#f2c46d" },
    spec: typewriter,
  },
  halftone: {
    name: "Riso print",
    touch: "tap to spill the third ink",
    light: { bg: "#0d0a12", ink: "#5b4f6e", a: "#ff6fae", b: "#3fa9f5", c: "#ffe14f" },
    spec: halftone,
  },
  crossstitch: {
    name: "Sampler",
    touch: "tap to stitch a flower",
    light: { bg: "#0c0a07", ink: "#5f5546", a: "#ef6262", b: "#62b37e", c: "#ffcf5c" },
    spec: crossstitch,
  },
  neon: {
    name: "Open late",
    touch: "tap to test the wiring",
    light: { bg: "#0a0608", ink: "#6a3c3c", a: "#ff3d8b", b: "#2ee6ff", c: "#ffe3f1" },
    spec: neon,
  },
  chalk: {
    name: "After class",
    touch: "tap to doodle",
    light: { bg: "#0b130f", ink: "#55695e", a: "#f1efe4", b: "#f4a7b9", c: "#f7de85" },
    spec: chalk,
  },
  mosaic: {
    name: "Tesserae",
    touch: "tap to send a ripple through the tiles",
    light: { bg: "#0b0907", ink: "#5a4d40", a: "#e8895b", b: "#3f7cc8", c: "#f6cf6a" },
    spec: mosaic,
  },
  stainedglass: {
    name: "Rose window",
    touch: "tap to light a pane",
    light: { bg: "#06060c", ink: "#454a72", a: "#f0475f", b: "#4b7bff", c: "#ffc35a" },
    spec: stainedglass,
  },
  papercut: {
    name: "Shadow box",
    touch: "tap to nudge the layers",
    light: { bg: "#0d0a0b", ink: "#6a5560", a: "#f2a066", b: "#9a7ae0", c: "#fff1dc" },
    spec: papercut,
  },
  doily: {
    name: "Lacework",
    touch: "tap to crochet another ring",
    light: { bg: "#0a0809", ink: "#5c5360", a: "#f3ede3", b: "#d9a7bf", c: "#f6e0a0" },
    spec: doily,
  },
  marble: {
    name: "Floating ink",
    touch: "tap to drop some ink",
    light: { bg: "#05080c", ink: "#3a4d62", a: "#8fb4ff", b: "#dcd5c6", c: "#ff7a5c" },
    spec: marble,
  },
};
