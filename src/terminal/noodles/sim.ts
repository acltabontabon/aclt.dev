import type { Kind, Variety } from "./varieties";

/**
 * The bowl, as physics: a few soft noodles, some things floating, and the
 * broth's surface. Pure and small on purpose.
 *
 * World units: the broth is a circle of radius 1, seen from a little above
 * (the drawing squashes depth). Each noodle is a rope of points with a
 * position across the bowl (x), into it (z) and a height above the broth
 * (y). In the broth a noodle drifts with the current and is held back by it;
 * lifted, it hangs from the chopsticks and swings; let go, it falls back and
 * splashes. Verlet integration with distance constraints: soft, a little
 * springy, cheap.
 */

export const SEGMENT = 0.042;
const POINTS = 36;
const MAX_POINTS = 140;
const GRAVITY = 3.4;
const RIPPLE_GRID = 44;
const RIPPLE_SPAN = 1.15;

export interface Strand {
  id: number;
  n: number;
  x: Float32Array;
  z: Float32Array;
  y: Float32Array;
  px: Float32Array;
  pz: Float32Array;
  py: Float32Array;
  seed: number;
  /** Its place in the arrangement. */
  slot?: number;
  /** Where it lies when left alone (before the bowl's slow turning). */
  rx: Float32Array;
  rz: Float32Array;
  /** Being slurped: 0 → 1, then gone. */
  eaten?: number;
  /** A noodle that doesn't end (rare). */
  endless?: boolean;
  /** Briefly heart-shaped (rare): seconds left. */
  heart?: number;
}

export interface Piece {
  id: number;
  kind: Kind;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  /** Size, in world units. */
  r: number;
  angle: number;
  spin: number;
  eaten?: number;
  /** Little flakes or rings scattered around the piece's position. */
  bits?: [number, number][];
}

export type Event =
  | { type: "splash"; x: number; z: number; strength: number }
  | { type: "slurp" }
  | { type: "eaten"; what: "noodle" | Kind }
  | { type: "tap" }
  | { type: "plop"; kind: Kind }
  | { type: "empty" };

export interface Hold {
  kind: "strand" | "piece";
  id: number;
  index: number;
  /** Where the chopsticks are: across, into, height. */
  x: number;
  z: number;
  y: number;
}

export interface Bowl {
  strands: Strand[];
  pieces: Piece[];
  /** Surface height field and its previous step. */
  h: Float32Array;
  hp: Float32Array;
  hold: Hold | null;
  /** Stirring: where, and how fast, in world units per second. */
  stir: { x: number; z: number; vx: number; vz: number } | null;
  /** Seconds of continuous stirring (a lot of it does something). */
  stirred: number;
  time: number;
  /** The whole arrangement turns, very slowly. */
  turn: number;
  next: number;
  /** Noodles still to drop in from a refill. */
  pouring: number;
  random: () => number;
}

// ——— making things ———

/**
 * Where a noodle lies when nobody disturbs it: the bowl is composed like a
 * served bowl, a sweep of noodles combed round the back in long parallel
 * arcs and a gentle wave of them across the front, each a little uneven.
 */
function rest(i: number, of: number, random: () => number): [Float32Array, Float32Array] {
  const rx = new Float32Array(MAX_POINTS);
  const rz = new Float32Array(MAX_POINTS);
  const arcs = Math.ceil(of * 0.55);
  const sway = 0.018 + random() * 0.026;
  const phase = random() * 6;
  const jitter = (random() - 0.5) * 0.06;
  const lean = (random() - 0.5) * 0.4;
  for (let j = 0; j < POINTS; j++) {
    let x: number;
    let z: number;
    if (i < arcs) {
      // round the back, from the left over to the right
      const r = 0.42 + (i / Math.max(1, arcs - 1)) * 0.36 + jitter;
      const a = Math.PI * 0.92 + lean + i * 0.08 + (j * SEGMENT) / r;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    } else {
      // a wave across the front
      const k = i - arcs;
      const offset = 0.3 + (k - (of - arcs) / 2) * 0.07 + jitter;
      x = -0.74 + j * SEGMENT * 0.95;
      z = offset + (0.13 + lean * 0.1) * Math.sin(x * 2.3 + 0.7 + lean);
    }
    // nothing perfectly combed
    const wob = Math.sin(j * 0.33 + phase) * sway;
    x += wob;
    z -= wob * 0.6;
    const r = Math.hypot(x, z);
    if (r > 0.86) {
      x *= 0.86 / r;
      z *= 0.86 / r;
    }
    rx[j] = x;
    rz[j] = z;
  }
  return [rx, rz];
}

function strandAt(id: number, slot: number, of: number, turn: number, random: () => number, height = 0): Strand {
  const [rx, rz] = rest(slot, of, random);
  const s: Strand = {
    id,
    n: POINTS,
    x: new Float32Array(MAX_POINTS),
    z: new Float32Array(MAX_POINTS),
    y: new Float32Array(MAX_POINTS),
    px: new Float32Array(MAX_POINTS),
    pz: new Float32Array(MAX_POINTS),
    py: new Float32Array(MAX_POINTS),
    seed: random() * 1000,
    rx,
    rz,
  };
  const c = Math.cos(turn);
  const sn = Math.sin(turn);
  for (let i = 0; i < POINTS; i++) {
    const x = rx[i] * c - rz[i] * sn;
    const z = rx[i] * sn + rz[i] * c;
    // poured from above, it falls as a loose loop
    const y = height ? height + Math.sin((i / POINTS) * Math.PI) * 0.25 : 0;
    s.x[i] = s.px[i] = x;
    s.z[i] = s.pz[i] = z;
    s.y[i] = s.py[i] = y;
  }
  return s;
}

const SIZE: Record<Kind, number> = { egg: 0.17, nori: 0.2, negi: 0.2, chashu: 0.19, naruto: 0.13, chili: 0.24, duck: 0.12 };

function piece(bowl: Bowl, kind: Kind, height: number): Piece {
  const r = bowl.random;
  const angle = r() * Math.PI * 2;
  // where things are served: the egg front left, nori at the back, the rest round the middle
  const SPOT: Partial<Record<Kind, [number, number]>> = { egg: [-0.34, 0.34], nori: [0.42, -0.62], chashu: [0.38, 0.22], naruto: [-0.12, -0.32], negi: [0.05, 0.02], chili: [0.18, 0.12] };
  const spot = height === 0 ? SPOT[kind] : undefined;
  const reach = kind === "nori" ? 0.62 : 0.15 + r() * 0.5;
  const p: Piece = {
    id: bowl.next++,
    kind,
    x: spot ? spot[0] : Math.cos(angle) * reach,
    z: spot ? spot[1] : kind === "nori" ? -Math.abs(Math.sin(angle)) * reach : Math.sin(angle) * reach,
    y: height,
    vx: 0,
    vz: 0,
    vy: 0,
    r: SIZE[kind],
    angle: (r() - 0.5) * 0.8,
    spin: (r() - 0.5) * 0.3,
  };
  if (kind === "negi" || kind === "chili") {
    p.bits = Array.from({ length: kind === "negi" ? 9 : 12 }, () => [(r() - 0.5) * 0.36, (r() - 0.5) * 0.36] as [number, number]);
  }
  return p;
}

export function createBowl(v: Variety, random: () => number = Math.random): Bowl {
  const bowl: Bowl = {
    strands: [],
    pieces: [],
    h: new Float32Array(RIPPLE_GRID * RIPPLE_GRID),
    hp: new Float32Array(RIPPLE_GRID * RIPPLE_GRID),
    hold: null,
    stir: null,
    stirred: 0,
    time: 0,
    turn: 0,
    next: 1,
    pouring: 0,
    random,
  };
  for (let i = 0; i < v.strands; i++) {
    const strand = strandAt(bowl.next++, i, v.strands, 0, random);
    strand.slot = i;
    bowl.strands.push(strand);
  }
  for (const kind of v.toppings) bowl.pieces.push(piece(bowl, kind, 0));
  return bowl;
}

// ——— the surface ———

const cell = (x: number, z: number) => {
  const gx = Math.round(((x + RIPPLE_SPAN) / (2 * RIPPLE_SPAN)) * (RIPPLE_GRID - 1));
  const gz = Math.round(((z + RIPPLE_SPAN) / (2 * RIPPLE_SPAN)) * (RIPPLE_GRID - 1));
  return gx > 0 && gz > 0 && gx < RIPPLE_GRID - 1 && gz < RIPPLE_GRID - 1 ? gz * RIPPLE_GRID + gx : -1;
};

/** Disturb the broth: a drop, a finger, a noodle falling back. */
export function ripple(bowl: Bowl, x: number, z: number, strength: number) {
  const i = cell(x, z);
  if (i < 0) return;
  bowl.h[i] += strength;
  for (const d of [1, -1, RIPPLE_GRID, -RIPPLE_GRID]) bowl.h[i + d] += strength * 0.5;
}

/** How high the broth is at a point (for drawing). */
export function surface(bowl: Bowl, x: number, z: number): number {
  const i = cell(x, z);
  return i < 0 ? 0 : bowl.h[i];
}

function waves(bowl: Bowl) {
  const { h, hp } = bowl;
  const g = RIPPLE_GRID;
  for (let z = 1; z < g - 1; z++) {
    for (let x = 1; x < g - 1; x++) {
      const i = z * g + x;
      const next = (h[i - 1] + h[i + 1] + h[i - g] + h[i + g]) * 0.5 - hp[i];
      hp[i] = next * 0.975;
    }
  }
  bowl.h = hp;
  bowl.hp = h;
}

// ——— holding things ———

/** Chopsticks down here (world point on the broth, or a lifted thing's place): pick up what's nearest, if anything is close. */
export function grab(bowl: Bowl, pick: (x: number, z: number, y: number) => number, reach: number): Event[] {
  let best: Hold | null = null;
  let bestD = reach;
  for (const p of bowl.pieces) {
    if (p.eaten !== undefined) continue;
    const d = pick(p.x, p.z, p.y) - p.r * 0.35;
    if (d < bestD) {
      bestD = d;
      best = { kind: "piece", id: p.id, index: 0, x: p.x, z: p.z, y: p.y };
    }
  }
  for (const s of bowl.strands) {
    if (s.eaten !== undefined) continue;
    for (let i = 0; i < s.n; i++) {
      const d = pick(s.x[i], s.z[i], s.y[i]);
      if (d < bestD) {
        bestD = d;
        best = { kind: "strand", id: s.id, index: i, x: s.x[i], z: s.z[i], y: s.y[i] };
      }
    }
  }
  bowl.hold = best;
  if (best?.kind === "strand") {
    const s = bowl.strands.find((t) => t.id === best.id)!;
    // now and then, a noodle that simply doesn't end
    if (bowl.random() < 0.025) s.endless = true;
  }
  return best ? [{ type: "tap" }] : [];
}

export function moveHold(bowl: Bowl, x: number, z: number, y: number) {
  if (!bowl.hold) return;
  const r = Math.hypot(x, z);
  const k = r > 1 ? 1 / r : 1;
  bowl.hold.x = x * k;
  bowl.hold.z = z * k;
  bowl.hold.y = Math.max(0, y);
}

export function release(bowl: Bowl) {
  bowl.hold = null;
}

/** Lifted this high, it's eaten. */
export const MOUTH = 1.35;

// ——— a step of time ———

export function step(bowl: Bowl, v: Variety, dt: number, calm = false): Event[] {
  const events: Event[] = [];
  const t = (bowl.time += dt);
  const pace = v.pace;
  const r = bowl.random;

  // a refill: noodles dropping in one after another
  if (bowl.pouring > 0 && r() < dt * 6) {
    bowl.pouring--;
    // into whichever place in the arrangement is free
    const taken = new Set(bowl.strands.map((x) => x.slot));
    const slot = [...Array(v.strands).keys()].find((k) => !taken.has(k)) ?? Math.floor(r() * v.strands);
    const fresh = strandAt(bowl.next++, slot, v.strands, bowl.turn, r, 0.9 + r() * 0.5);
    fresh.slot = slot;
    bowl.strands.push(fresh);
  }

  // the broth breathes: the simmer's small bubbles, and its slow turning
  if (!calm && r() < dt * 2.2 * pace) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.85;
    ripple(bowl, Math.cos(a) * d, Math.sin(a) * d, 0.012 + r() * 0.012);
  }
  const current = calm ? 0 : 0.035 * pace;
  bowl.turn += current * dt * 0.8;
  const tc = Math.cos(bowl.turn);
  const ts = Math.sin(bowl.turn);
  const flow = (x: number, z: number): [number, number] => {
    // a slow turn round the bowl, with a little wandering in it
    const wander = Math.sin(t * 0.21 + x * 1.3) * 0.015 + Math.cos(t * 0.17 + z * 1.1) * 0.015;
    let fx = -z * current + wander * pace;
    let fz = x * current + Math.sin(t * 0.13 + x * 1.2) * 0.012 * pace;
    // near the wall, a little nudge back in, so the bowl doesn't empty its middle
    const r = Math.hypot(x, z);
    if (r > 0.78) {
      const nudge = (r - 0.78) * 0.25;
      fx -= (x / r) * nudge;
      fz -= (z / r) * nudge;
    }
    const st = bowl.stir;
    if (st) {
      const dx = x - st.x;
      const dz = z - st.z;
      const d2 = dx * dx + dz * dz;
      const fall = Math.exp(-d2 / 0.09);
      fx += st.vx * fall * 0.8 - dz * fall * 0.9;
      fz += st.vz * fall * 0.8 + dx * fall * 0.9;
    }
    return [fx, fz];
  };

  if (bowl.stir) {
    bowl.stirred += dt;
    const speed = Math.hypot(bowl.stir.vx, bowl.stir.vz);
    ripple(bowl, bowl.stir.x, bowl.stir.z, Math.min(0.06, speed * 0.02));
  } else bowl.stirred = Math.max(0, bowl.stirred - dt * 2);

  // ——— noodles ———
  const hold = bowl.hold;
  for (const s of bowl.strands) {
    const n = s.n;
    const held = hold?.kind === "strand" && hold.id === s.id ? hold : null;
    // slurped: reeled up past the top, the tail following, then gone
    if (s.eaten !== undefined) {
      s.eaten += dt / 0.9;
      for (let i = 0; i < n; i++) {
        s.y[i] += dt * (2.2 + s.eaten * 4);
        if (i > 0) {
          s.x[i] += (s.x[i - 1] - s.x[i]) * 0.35;
          s.z[i] += (s.z[i - 1] - s.z[i]) * 0.35;
          s.y[i] += (s.y[i - 1] - s.y[i]) * 0.35;
        }
      }
      continue;
    }
    for (let i = 0; i < n; i++) {
      const inBroth = s.y[i] <= 0.002;
      // in the broth a noodle is carried at the broth's own pace, not pushed: it drifts, it doesn't race
      let vx = s.x[i] - s.px[i];
      let vz = s.z[i] - s.pz[i];
      let vy = (s.y[i] - s.py[i]) * (inBroth ? 0.6 : 0.992);
      s.px[i] = s.x[i];
      s.pz[i] = s.z[i];
      s.py[i] = s.y[i];
      if (inBroth || v.lift) {
        const [fx, fz] = flow(s.x[i], s.z[i]);
        const drag = inBroth ? 0.08 : 0.03;
        vx += (fx * dt - vx) * drag;
        vz += (fz * dt - vz) * drag;
      } else {
        vx *= 0.992;
        vz *= 0.992;
      }
      // the forbidden broth holds its noodles up, swaying, as if weightless
      let gy = -GRAVITY;
      if (v.lift && !held) {
        const float = 0.06 + 0.1 * (0.5 + 0.5 * Math.sin(t * 0.6 + i * 0.32 + s.seed));
        gy = (float - s.y[i]) * 14;
        vy *= 0.92;
      }
      vy += gy * dt * dt;
      s.x[i] += vx;
      s.z[i] += vz;
      s.y[i] += vy;
    }
    // the occasional heart, held a moment
    if (s.heart && s.heart > 0) {
      s.heart -= dt;
      let mx = 0;
      let mz = 0;
      for (let i = 0; i < n; i++) {
        mx += s.x[i] / n;
        mz += s.z[i] / n;
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const hx = 16 * Math.sin(a) ** 3 * 0.018;
        const hz = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.018;
        s.x[i] += (mx + hx - s.x[i]) * 0.08;
        s.z[i] += (mz + hz - s.z[i]) * 0.08;
      }
    }
    if (held) {
      s.x[held.index] = held.x;
      s.z[held.index] = held.z;
      s.y[held.index] = held.y;
      // a noodle with no end keeps coming out of the broth
      if (s.endless && s.n < MAX_POINTS && held.y > 0.5 && s.y[s.n - 1] < 0.05 && r() < dt * 8) {
        const k = s.n++;
        s.x[k] = s.px[k] = s.x[k - 1] + (r() - 0.5) * SEGMENT;
        s.z[k] = s.pz[k] = s.z[k - 1] + (r() - 0.5) * SEGMENT;
        s.y[k] = s.py[k] = 0;
      }
    }
    // keep the rope a rope: a few passes of distance constraints, a little stiffness
    for (let pass = 0; pass < 5; pass++) {
      for (let i = 0; i < s.n - 1; i++) {
        const dx = s.x[i + 1] - s.x[i];
        const dz = s.z[i + 1] - s.z[i];
        const dy = s.y[i + 1] - s.y[i];
        const d = Math.hypot(dx, dz, dy) || 1e-6;
        const f = ((d - SEGMENT) / d) * 0.5;
        const pinA = held && held.index === i;
        const pinB = held && held.index === i + 1;
        const wa = pinA ? 0 : pinB ? 2 : 1;
        const wb = pinB ? 0 : pinA ? 2 : 1;
        s.x[i] += dx * f * wa;
        s.z[i] += dz * f * wa;
        s.y[i] += dy * f * wa;
        s.x[i + 1] -= dx * f * wb;
        s.z[i + 1] -= dz * f * wb;
        s.y[i + 1] -= dy * f * wb;
      }
      for (let i = 0; i < s.n - 2; i++) {
        // soft bending: neighbours-but-one don't fold onto each other
        const dx = s.x[i + 2] - s.x[i];
        const dz = s.z[i + 2] - s.z[i];
        const dy = s.y[i + 2] - s.y[i];
        const d = Math.hypot(dx, dz, dy) || 1e-6;
        // noodles are springy: they bend in long curves, they don't crumple
        const want = SEGMENT * 1.85;
        if (d >= want) continue;
        const f = ((d - want) / d) * 0.22;
        if (!(held && held.index === i)) {
          s.x[i] += dx * f;
          s.z[i] += dz * f;
          s.y[i] += dy * f;
        }
        if (!(held && held.index === i + 2)) {
          s.x[i + 2] -= dx * f;
          s.z[i + 2] -= dz * f;
          s.y[i + 2] -= dy * f;
        }
      }
    }
    // left alone in the broth, a noodle settles back into the arrangement, slowly
    const settle = (calm ? 0.6 : 0.35) * dt;
    for (let i = 0; i < Math.min(s.n, POINTS); i++) {
      if (s.y[i] > 0.01 || (held && Math.abs(held.index - i) < 6)) continue;
      const st = bowl.stir;
      const stirred = st ? Math.exp(-((s.x[i] - st.x) ** 2 + (s.z[i] - st.z) ** 2) / 0.12) : 0;
      const tx = s.rx[i] * tc - s.rz[i] * ts;
      const tz = s.rx[i] * ts + s.rz[i] * tc;
      s.x[i] += (tx - s.x[i]) * settle * (1 - stirred);
      s.z[i] += (tz - s.z[i]) * settle * (1 - stirred);
    }
    // the bowl: the broth below, the wall around
    for (let i = 0; i < s.n; i++) {
      if (s.y[i] < 0) {
        const fall = s.py[i] - s.y[i];
        if (fall > 0.025 && r() < 0.25) events.push({ type: "splash", x: s.x[i], z: s.z[i], strength: fall });
        if (fall > 0.01) ripple(bowl, s.x[i], s.z[i], Math.min(0.08, fall * 1.4));
        s.y[i] = 0;
      }
      const rr = Math.hypot(s.x[i], s.z[i]);
      const wall = s.y[i] > 0.3 ? 1.05 : 0.95;
      if (rr > wall) {
        s.x[i] *= wall / rr;
        s.z[i] *= wall / rr;
      }
    }
    // lifted up to where a mouth would be: eaten
    if (held && held.y > MOUTH) {
      s.eaten = 0;
      bowl.hold = null;
      events.push({ type: "slurp" }, { type: "eaten", what: "noodle" });
    }
  }
  const before = bowl.strands.length;
  bowl.strands = bowl.strands.filter((s) => s.eaten === undefined || s.eaten < 1);
  if (before && !bowl.strands.length && !bowl.pouring) events.push({ type: "empty" });

  // ——— things floating ———
  for (const p of bowl.pieces) {
    const held = hold?.kind === "piece" && hold.id === p.id;
    if (p.eaten !== undefined) {
      p.eaten += dt / 0.7;
      p.y += dt * 3;
      continue;
    }
    if (held && hold) {
      p.x = hold.x;
      p.z = hold.z;
      p.y = hold.y;
      p.vx = p.vz = p.vy = 0;
      if (hold.y > MOUTH) {
        p.eaten = 0;
        bowl.hold = null;
        events.push({ type: "slurp" }, { type: "eaten", what: p.kind });
      }
      continue;
    }
    if (p.y > 0) {
      p.vy -= GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        events.push({ type: "plop", kind: p.kind }, { type: "splash", x: p.x, z: p.z, strength: -p.vy * 0.05 });
        ripple(bowl, p.x, p.z, Math.min(0.25, -p.vy * 0.05));
        p.y = 0;
        p.vy = 0;
      }
    } else {
      const [fx, fz] = flow(p.x, p.z);
      p.vx += (fx - p.vx) * Math.min(1, dt * 2);
      p.vz += (fz - p.vz) * Math.min(1, dt * 2);
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.angle += (p.spin * 0.2 + (fx - fz) * 0.4) * dt;
    }
    const rr = Math.hypot(p.x, p.z);
    const wall = 0.92 - p.r * 0.5;
    if (rr > wall) {
      p.x *= wall / rr;
      p.z *= wall / rr;
    }
  }
  // floating things keep a little apart
  for (let a = 0; a < bowl.pieces.length; a++) {
    for (let b = a + 1; b < bowl.pieces.length; b++) {
      const p = bowl.pieces[a];
      const q = bowl.pieces[b];
      if (p.y > 0 || q.y > 0) continue;
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const d = Math.hypot(dx, dz) || 1e-6;
      const want = (p.r + q.r) * 0.6;
      if (d < want) {
        const f = ((want - d) / d) * 0.25;
        p.x -= dx * f;
        p.z -= dz * f;
        q.x += dx * f;
        q.z += dz * f;
      }
    }
  }
  bowl.pieces = bowl.pieces.filter((p) => p.eaten === undefined || p.eaten < 1);

  if (!calm) waves(bowl);
  return events;
}

// ——— the visitor's other hand ———

/** Something dropped in from above. */
export function add(bowl: Bowl, kind: Kind) {
  const same = bowl.pieces.filter((p) => p.kind === kind && p.eaten === undefined);
  // a bowl only holds so much nori
  if (same.length >= (kind === "negi" || kind === "chili" ? 2 : 3)) bowl.pieces.splice(bowl.pieces.indexOf(same[0]), 1);
  bowl.pieces.push(piece(bowl, kind, 1.1 + bowl.random() * 0.3));
}

/** Another bowl's worth: whatever is missing comes pouring in. */
export function refill(bowl: Bowl, v: Variety): number {
  const missing = Math.max(0, v.strands - bowl.strands.length - bowl.pouring);
  bowl.pouring += missing;
  return missing;
}

/** Now and then a noodle, left alone, lies down in the shape of a heart. */
export function heart(bowl: Bowl) {
  const free = bowl.strands.filter((s) => s.eaten === undefined && !(bowl.hold?.kind === "strand" && bowl.hold.id === s.id));
  if (free.length) free[Math.floor(bowl.random() * free.length)].heart = 5;
}

export const remaining = (bowl: Bowl) => bowl.strands.filter((s) => s.eaten === undefined).length + bowl.pouring;
