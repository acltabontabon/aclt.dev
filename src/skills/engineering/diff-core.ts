/**
 * A line diff (Myers' O(ND) algorithm) with character-level highlighting
 * inside changed line pairs. No dependencies; capped so a huge or wildly
 * different input says so instead of freezing the page.
 */

export type EditType = "equal" | "delete" | "insert";

/** One step of an edit script: indices into a (delete/equal) and b (insert/equal). */
export interface Edit {
  type: EditType;
  a: number;
  b: number;
}

/**
 * The shortest edit script turning `a` into `b`, or null when it would take
 * more than `maxD` edits (after trimming the common prefix and suffix).
 */
export function myers<T>(a: readonly T[], b: readonly T[], maxD = Infinity, eq: (x: T, y: T) => boolean = Object.is): Edit[] | null {
  let start = 0;
  while (start < a.length && start < b.length && eq(a[start], b[start])) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && eq(a[endA - 1], b[endB - 1])) {
    endA--;
    endB--;
  }
  const n = endA - start;
  const m = endB - start;
  const middle = core(n, m, (x, y) => eq(a[start + x], b[start + y]), maxD);
  if (!middle) return null;
  const out: Edit[] = [];
  for (let i = 0; i < start; i++) out.push({ type: "equal", a: i, b: i });
  for (const e of middle) out.push({ type: e.type, a: e.a + start, b: e.b + start });
  for (let i = 0; i < a.length - endA; i++) out.push({ type: "equal", a: endA + i, b: endB + i });
  return out;
}

function core(n: number, m: number, eq: (x: number, y: number) => boolean, maxD: number): Edit[] | null {
  const max = n + m;
  if (max === 0) return [];
  const limit = Math.min(max, maxD);
  const offset = limit + 1;
  const v = new Int32Array(2 * limit + 3);
  v[offset + 1] = 0;
  // v as it was at the start of each step: k in [-d-1, d+1]
  const trace: Int32Array[] = [];
  let found = -1;
  outer: for (let d = 0; d <= limit; d++) {
    trace.push(v.slice(offset - d - 1, offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && eq(x, y)) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break outer;
      }
    }
  }
  if (found < 0) return null;

  const edits: Edit[] = [];
  let x = n;
  let y = m;
  for (let d = found; d >= 0; d--) {
    const vd = trace[d];
    const at = (k: number) => vd[k + d + 1];
    const k = x - y;
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : at(prevK);
    const prevY = d === 0 ? 0 : prevX - prevK;
    while (x > prevX && y > prevY) {
      x--;
      y--;
      edits.push({ type: "equal", a: x, b: y });
    }
    if (d > 0) {
      if (x === prevX) edits.push({ type: "insert", a: x, b: prevY });
      else edits.push({ type: "delete", a: prevX, b: y });
    }
    x = prevX;
    y = prevY;
  }
  return edits.reverse();
}

/* ───────── lines ───────── */

export const LIMITS = {
  /** Per side. */
  chars: 2_000_000,
  lines: 20_000,
  /** Changed lines beyond this make Myers slow; say so instead. */
  edits: 2_000,
  /** Character highlighting only for line pairs shorter than this. */
  pairChars: 2_000,
};

export interface DiffOptions {
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
}

export interface Segment {
  text: string;
  changed: boolean;
}

export interface Row {
  type: EditType;
  /** 1-based line numbers. */
  aLine?: number;
  bLine?: number;
  text: string;
  /** For a changed line paired with its counterpart: which characters differ. */
  segments?: Segment[];
}

export type DiffResult =
  | {
      ok: true;
      rows: Row[];
      added: number;
      removed: number;
      unchanged: number;
      /** One side ends with a newline and the other doesn't. */
      eolDiffers: boolean;
      identical: boolean;
    }
  | { ok: false; reason: "too-big" | "too-different"; message: string };

export function splitLines(text: string): { lines: string[]; finalNewline: boolean } {
  if (text === "") return { lines: [], finalNewline: false };
  const lines = text.split(/\r\n|\r|\n/);
  const finalNewline = lines.length > 1 && lines[lines.length - 1] === "";
  if (finalNewline) lines.pop();
  return { lines, finalNewline };
}

function keyOf(line: string, options: DiffOptions): string {
  let key = line;
  if (options.ignoreWhitespace) key = key.replace(/\s+/g, " ").trim();
  if (options.ignoreCase) key = key.toLowerCase();
  return key;
}

export function diffText(before: string, after: string, options: DiffOptions = {}): DiffResult {
  if (before.length > LIMITS.chars || after.length > LIMITS.chars) {
    return { ok: false, reason: "too-big", message: `Each side can be up to ${(LIMITS.chars / 1e6).toFixed(0)} million characters here. This is more than that.` };
  }
  const A = splitLines(before);
  const B = splitLines(after);
  if (A.lines.length > LIMITS.lines || B.lines.length > LIMITS.lines) {
    return { ok: false, reason: "too-big", message: `Each side can be up to ${LIMITS.lines.toLocaleString("en-US")} lines here. This has ${Math.max(A.lines.length, B.lines.length).toLocaleString("en-US")}.` };
  }
  // intern lines so comparisons are integer comparisons
  const ids = new Map<string, number>();
  const intern = (line: string) => {
    const key = keyOf(line, options);
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    return id;
  };
  const a = A.lines.map(intern);
  const b = B.lines.map(intern);
  const edits = myers(a, b, LIMITS.edits);
  if (!edits) {
    return {
      ok: false,
      reason: "too-different",
      message: `These differ in more than ${LIMITS.edits.toLocaleString("en-US")} lines. Working that out in a browser tab would freeze it, so I stopped. Compare smaller pieces.`,
    };
  }

  const rows: Row[] = [];
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (let i = 0; i < edits.length; ) {
    const e = edits[i];
    if (e.type === "equal") {
      rows.push({ type: "equal", aLine: e.a + 1, bLine: e.b + 1, text: B.lines[e.b] });
      unchanged++;
      i++;
      continue;
    }
    // a run of changes: deletes and inserts, in whatever order Myers left them
    const dels: Edit[] = [];
    const ins: Edit[] = [];
    while (i < edits.length && edits[i].type !== "equal") {
      (edits[i].type === "delete" ? dels : ins).push(edits[i]);
      i++;
    }
    removed += dels.length;
    added += ins.length;
    const delRows: Row[] = dels.map((d) => ({ type: "delete", aLine: d.a + 1, text: A.lines[d.a] }));
    const insRows: Row[] = ins.map((d) => ({ type: "insert", bLine: d.b + 1, text: B.lines[d.b] }));
    for (let p = 0; p < Math.min(delRows.length, insRows.length); p++) {
      const pair = charDiff(delRows[p].text, insRows[p].text);
      if (pair) {
        delRows[p].segments = pair.before;
        insRows[p].segments = pair.after;
      }
    }
    rows.push(...delRows, ...insRows);
  }
  return {
    ok: true,
    rows,
    added,
    removed,
    unchanged,
    eolDiffers: A.lines.length > 0 && B.lines.length > 0 && A.finalNewline !== B.finalNewline,
    identical: added === 0 && removed === 0 && before === after,
  };
}

/** Characters that differ between two lines, or null when they're too long or too unlike to be worth it. */
export function charDiff(before: string, after: string): { before: Segment[]; after: Segment[] } | null {
  if (before.length > LIMITS.pairChars || after.length > LIMITS.pairChars) return null;
  const a = Array.from(before);
  const b = Array.from(after);
  const edits = myers(a, b, Math.max(8, Math.ceil((a.length + b.length) * 0.6)));
  if (!edits) return null;
  const same = edits.filter((e) => e.type === "equal").length;
  // mostly rewritten: highlighting every other character helps nobody
  if (Math.max(a.length, b.length) > 0 && same / Math.max(a.length, b.length) < 0.3) return null;
  const left: Segment[] = [];
  const right: Segment[] = [];
  const push = (list: Segment[], text: string, changed: boolean) => {
    const last = list[list.length - 1];
    if (last && last.changed === changed) last.text += text;
    else list.push({ text, changed });
  };
  for (const e of edits) {
    if (e.type === "equal") {
      push(left, a[e.a], false);
      push(right, b[e.b], false);
    } else if (e.type === "delete") push(left, a[e.a], true);
    else push(right, b[e.b], true);
  }
  return { before: left, after: right };
}

/* ───────── presentation helpers ───────── */

export interface SidePair {
  left?: Row;
  right?: Row;
}

/** Rows for a side-by-side view: changes zipped, equal lines on both sides. */
export function sideBySide(rows: readonly Row[]): SidePair[] {
  const out: SidePair[] = [];
  for (let i = 0; i < rows.length; ) {
    if (rows[i].type === "equal") {
      out.push({ left: rows[i], right: rows[i] });
      i++;
      continue;
    }
    const dels: Row[] = [];
    const ins: Row[] = [];
    while (i < rows.length && rows[i].type !== "equal") {
      (rows[i].type === "delete" ? dels : ins).push(rows[i]);
      i++;
    }
    for (let p = 0; p < Math.max(dels.length, ins.length); p++) out.push({ left: dels[p], right: ins[p] });
  }
  return out;
}

export type Piece<T> = { kind: "rows"; items: T[]; from: number } | { kind: "gap"; count: number; from: number };

/**
 * Collapses long runs of unchanged lines, keeping `context` lines around
 * each change. `isEqual` says which items count as unchanged.
 */
export function collapse<T>(items: readonly T[], isEqual: (item: T) => boolean, context = 3): Piece<T>[] {
  const keep = new Array<boolean>(items.length).fill(false);
  items.forEach((item, i) => {
    if (isEqual(item)) return;
    for (let j = Math.max(0, i - context); j <= Math.min(items.length - 1, i + context); j++) keep[j] = true;
  });
  const out: Piece<T>[] = [];
  for (let i = 0; i < items.length; ) {
    const k = keep[i];
    let j = i;
    while (j < items.length && keep[j] === k) j++;
    // a gap of one or two lines isn't worth a fold
    if (k || j - i <= 2) {
      const last = out[out.length - 1];
      if (last && last.kind === "rows") last.items.push(...items.slice(i, j));
      else out.push({ kind: "rows", items: items.slice(i, j), from: i });
    } else out.push({ kind: "gap", count: j - i, from: i });
    i = j;
  }
  return out;
}
