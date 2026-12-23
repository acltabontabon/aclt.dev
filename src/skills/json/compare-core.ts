import { myers } from "./text-diff";
import { canonicalNumber, numericEqual } from "./notes";
import { print } from "./print";
import { ARRAY, NUMBER, OBJECT, STRING, TYPE, decode, keyOf, type Tape } from "./tape";

/**
 * What changed between two documents, by structure rather than by line.
 * Object members are matched by key, so formatting and property order never
 * count as changes (a reordering is mentioned, not counted). Array items are
 * matched in order by default, aligned so an insertion doesn't make every
 * later item look changed; matching them as a set, or by an identifying key,
 * is a choice the visitor makes, never a default. A number written
 * differently but equal in value (1.0 and 1, 1e3 and 1000) is "rewritten",
 * reported apart from real changes. Duplicate keys are matched in the order
 * they appear, and said so.
 */

export interface Doc {
  tape: Tape;
  text: string;
}

export type Op = "added" | "removed" | "changed" | "retyped" | "rewritten";
export type ArrayMode = "order" | "set" | "key";

export interface DiffNode {
  op: "same" | "inner" | Op;
  /** The key, or the item's index (in the after document, or the before one if it was removed). */
  label: string | number | null;
  /** For a matched array item that moved: where it was. */
  was?: number;
  a: number;
  b: number;
  children?: DiffNode[];
  /** An object whose shared properties are in a different order. */
  reordered?: boolean;
  /** An object with a repeated key, compared occurrence by occurrence. */
  duplicates?: boolean;
}

interface Change {
  op: Op;
  path: (string | number)[];
  a: number;
  b: number;
}

export interface Comparison {
  root: DiffNode;
  changes: Change[];
  counts: Record<Op, number>;
  reordered: number;
  duplicates: number;
  /** Stopped counting after this many changes. */
  truncated: boolean;
  /** An array too long and too different to align, compared position by position. */
  positional: number;
}

/* ───────── hashing: identical subtrees, in any property order ───────── */

function fnv(s: string, h = 0x811c9dc5): number {
  for (let k = 0; k < s.length; k++) {
    h ^= s.charCodeAt(k);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The arrays whose items are matched wherever they are: every one as a set, or those with records that carry the key. */
function unordered({ tape, text }: Doc, mode: ArrayMode, key: string | null | undefined): Uint8Array {
  const loose = new Uint8Array(tape.count);
  if (mode === "order") return loose;
  for (let k = 0; k < tape.count; k++) {
    if (mode === "set") loose[k] = Number(tape.kind[k] === ARRAY);
    else if (key && k > 0 && tape.kind[k] === OBJECT && tape.kind[tape.parent[k]] === ARRAY && !loose[tape.parent[k]]) {
      const v = memberValue(tape, text, k, key);
      if (v >= 0 && tape.kind[v] > ARRAY) loose[tape.parent[k]] = 1;
    }
  }
  return loose;
}

/** A hash per value, equal for values that compare as the same (key order and number spelling aside, and the order of `loose` arrays). */
function hashes(doc: Doc, loose: Uint8Array): Uint32Array {
  const { tape, text } = doc;
  const h = new Uint32Array(tape.count);
  const acc = new Uint32Array(tape.count);
  for (let k = tape.count - 1; k >= 0; k--) {
    const kind = tape.kind[k];
    let own: number;
    if (kind === OBJECT || kind === ARRAY) own = mix((acc[k] ^ Math.imul(kind + 1, 0x9e3779b1) ^ tape.size[k]) >>> 0);
    else if (kind === STRING) own = mix(fnv(decode(text, tape.start[k], tape.end[k]), 0x5bd1e995));
    else if (kind === NUMBER) own = mix(fnv(canonicalNumber(text.slice(tape.start[k], tape.end[k])), 0x27d4eb2f));
    else own = mix(kind * 0x165667b1 + 7);
    h[k] = own;
    const p = tape.parent[k];
    if (p >= 0) {
      const part = tape.kind[p] === OBJECT ? mix((fnv(keyOf(tape, text, k)!) ^ Math.imul(own, 0x2545f491)) >>> 0) : mix((own ^ (loose[p] ? 0x632be5ab : Math.imul(tape.ord[k] + 1, 0x9e3779b1))) >>> 0);
      acc[p] = (acc[p] + part) >>> 0;
    }
  }
  return h;
}

/* ───────── the comparison ───────── */

const ITEM_KEYS = ["id", "uuid", "_id", "key", "slug", "code", "sku", "name", "email"];

/** A property that identifies the items of some array of objects in both documents, if there is one. */
export function suggestKey(A: Doc, B: Doc): string | null {
  const votes = new Map<string, number>();
  for (const doc of [A, B]) {
    const { tape, text } = doc;
    for (let k = 0; k < tape.count; k++) {
      if (tape.kind[k] !== ARRAY || tape.size[k] < 2) continue;
      const items: number[] = [];
      let objects = true;
      for (let c = k + 1; c < tape.skip[k]; c = tape.skip[c]) {
        if (tape.kind[c] !== OBJECT) {
          objects = false;
          break;
        }
        items.push(c);
      }
      if (!objects) continue;
      for (const key of ITEM_KEYS) {
        const seen = new Set<string>();
        const ok = items.every((item) => {
          const v = memberValue(tape, text, item, key);
          if (v < 0 || tape.kind[v] <= ARRAY) return false;
          const id = text.slice(tape.start[v], tape.end[v]);
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        if (ok) {
          votes.set(key, (votes.get(key) ?? 0) + 1);
          break;
        }
      }
    }
  }
  let best: string | null = null;
  for (const [key, n] of votes) if (!best || n > votes.get(best)!) best = key;
  return best;
}

function memberValue(tape: Tape, text: string, object: number, key: string): number {
  for (let c = object + 1; c < tape.skip[object]; c = tape.skip[c]) if (keyOf(tape, text, c) === key) return c;
  return -1;
}

/**
 * The comparison and the rows it is read as walk both trees with ordinary
 * recursion, unlike the parser. Past this nesting they are declined, rather
 * than overflowing the call stack in the middle of a render.
 */
export const COMPARE_DEPTH = 500;

export const tooDeep = (A: Doc, B: Doc): boolean => A.tape.maxDepth >= COMPARE_DEPTH || B.tape.maxDepth >= COMPARE_DEPTH;

export function compare(A: Doc, B: Doc, options: { arrays?: ArrayMode; key?: string | null; limit?: number } = {}): Comparison {
  const mode = options.arrays ?? "order";
  const limit = options.limit ?? 5000;
  const looseA = unordered(A, mode, options.key);
  const looseB = unordered(B, mode, options.key);
  const ha = hashes(A, looseA);
  const hb = hashes(B, looseB);
  const counts: Record<Op, number> = { added: 0, removed: 0, changed: 0, retyped: 0, rewritten: 0 };
  const changes: Change[] = [];
  let reordered = 0;
  let duplicates = 0;
  let positional = 0;
  let truncated = false;
  const path: (string | number)[] = [];

  const note = (node: DiffNode): DiffNode => {
    if (node.op !== "same" && node.op !== "inner") {
      counts[node.op]++;
      if (changes.length < limit) changes.push({ op: node.op, path: [...path], a: node.a, b: node.b });
      else truncated = true;
    }
    return node;
  };

  const leaf = (op: Op, label: DiffNode["label"], a: number, b: number) => {
    if (label !== null) path.push(label);
    const node = note({ op, label, a, b });
    if (label !== null) path.pop();
    return node;
  };

  /** How much two values look like versions of each other, from 0 to 1. */
  const similarity = (x: number, y: number): number => {
    const kx = A.tape.kind[x];
    const ky = B.tape.kind[y];
    // two plain values in the same place are probably one value that changed, even its type
    if (kx > ARRAY && ky > ARRAY) return TYPE[kx] === TYPE[ky] ? 0.4 : 0.3;
    if (kx !== ky) return 0;
    const parts = (doc: Doc, hs: Uint32Array, n: number) => {
      const set = new Map<string, number>();
      let k = 0;
      for (let c = n + 1; c < doc.tape.skip[n] && k < 400; c = doc.tape.skip[c], k++) {
        const id = kx === OBJECT ? `${keyOf(doc.tape, doc.text, c)}\u0000${hs[c]}` : String(hs[c]);
        set.set(id, (set.get(id) ?? 0) + 1);
      }
      return { set, size: k };
    };
    const px = parts(A, ha, x);
    const py = parts(B, hb, y);
    if (px.size === 0 && py.size === 0) return 1;
    let shared = 0;
    for (const [id, n] of px.set) shared += Math.min(n, py.set.get(id) ?? 0);
    let keys = 0;
    if (kx === OBJECT) {
      const kxs = new Set([...px.set.keys()].map((id) => id.slice(0, id.indexOf("\u0000"))));
      for (const id of py.set.keys()) if (kxs.has(id.slice(0, id.indexOf("\u0000")))) keys++;
    }
    const most = Math.max(px.size, py.size);
    return (0.85 * shared) / most + (0.15 * keys) / most;
  };

  /** Pairs from two runs, in order, that most look like versions of each other. */
  const align = (dels: number[], ins: number[]): [number, number][] => {
    if (!dels.length || !ins.length) return [];
    if (dels.length === 1 && ins.length === 1) return similarity(dels[0], ins[0]) > 0 ? [[0, 0]] : [];
    if (dels.length * ins.length > 2500) return Array.from({ length: Math.min(dels.length, ins.length) }, (_, k) => [k, k] as [number, number]);
    const n = dels.length;
    const m = ins.length;
    const score = new Float64Array((n + 1) * (m + 1));
    const sim = new Float64Array(n * m);
    for (let x = 0; x < n; x++) for (let y = 0; y < m; y++) sim[x * m + y] = similarity(dels[x], ins[y]);
    for (let x = 1; x <= n; x++) {
      for (let y = 1; y <= m; y++) {
        const s = sim[(x - 1) * m + (y - 1)];
        score[x * (m + 1) + y] = Math.max(score[(x - 1) * (m + 1) + y], score[x * (m + 1) + y - 1], s >= 0.3 ? score[(x - 1) * (m + 1) + y - 1] + s : 0);
      }
    }
    const pairs: [number, number][] = [];
    let x = n;
    let y = m;
    while (x > 0 && y > 0) {
      const here = score[x * (m + 1) + y];
      if (here === score[(x - 1) * (m + 1) + y]) x--;
      else if (here === score[x * (m + 1) + y - 1]) y--;
      else {
        pairs.push([x - 1, y - 1]);
        x--;
        y--;
      }
    }
    return pairs.reverse();
  };

  const walk = (a: number, b: number, label: DiffNode["label"]): DiffNode => {
    if (label !== null) path.push(label);
    try {
      const ka = A.tape.kind[a];
      const kb = B.tape.kind[b];
      const sameType = ka === kb || (ka >= 4 && ka <= 5 && kb >= 4 && kb <= 5);
      if (!sameType || (TYPE[ka] === "boolean" && ka !== kb)) {
        return note({ op: TYPE[ka] === TYPE[kb] ? "changed" : "retyped", label, a, b });
      }
      if (ka === STRING) {
        const ra = A.text.slice(A.tape.start[a], A.tape.end[a]);
        const rb = B.text.slice(B.tape.start[b], B.tape.end[b]);
        if (ra === rb) return { op: "same", label, a, b };
        return note({ op: decode(A.text, A.tape.start[a], A.tape.end[a]) === decode(B.text, B.tape.start[b], B.tape.end[b]) ? "rewritten" : "changed", label, a, b });
      }
      if (ka === NUMBER) {
        const ra = A.text.slice(A.tape.start[a], A.tape.end[a]);
        const rb = B.text.slice(B.tape.start[b], B.tape.end[b]);
        if (ra === rb) return { op: "same", label, a, b };
        return note({ op: numericEqual(ra, rb) ? "rewritten" : "changed", label, a, b });
      }
      if (ka === OBJECT) return objects(a, b, label);
      if (ka === ARRAY) return arrays(a, b, label);
      return { op: "same", label, a, b };
    } finally {
      if (label !== null) path.pop();
    }
  };

  const settle = (node: DiffNode): DiffNode => {
    if (node.children?.every((c) => c.op === "same") && !node.reordered) return { ...node, op: "same", children: undefined };
    return node;
  };

  const objects = (a: number, b: number, label: DiffNode["label"]): DiffNode => {
    const group = (doc: Doc, node: number) => {
      const map = new Map<string, number[]>();
      const order: number[] = [];
      for (let c = node + 1; c < doc.tape.skip[node]; c = doc.tape.skip[c]) {
        const key = keyOf(doc.tape, doc.text, c)!;
        const list = map.get(key);
        if (list) list.push(c);
        else map.set(key, [c]);
        order.push(c);
      }
      return { map, order };
    };
    const ga = group(A, a);
    const gb = group(B, b);
    let dup = false;
    for (const list of ga.map.values()) if (list.length > 1) dup = true;
    for (const list of gb.map.values()) if (list.length > 1) dup = true;
    if (dup) duplicates++;
    // each member of B, with its partner in A (by key and occurrence)
    const partnerOfB = new Map<number, number>();
    const partnerOfA = new Map<number, number>();
    for (const [key, listB] of gb.map) {
      const listA = ga.map.get(key) ?? [];
      for (let k = 0; k < Math.min(listA.length, listB.length); k++) {
        partnerOfB.set(listB[k], listA[k]);
        partnerOfA.set(listA[k], listB[k]);
      }
    }
    // shared properties in a different order?
    let last = -1;
    let moved = false;
    for (const m of ga.order) {
      const p = partnerOfA.get(m);
      if (p === undefined) continue;
      const pos = B.tape.ord[p];
      if (pos < last) moved = true;
      last = pos;
    }
    if (moved) reordered++;
    // removed members sit after the member that preceded them in A
    const removedAfter = new Map<number, number[]>();
    let anchor = -1;
    for (const m of ga.order) {
      const p = partnerOfA.get(m);
      if (p !== undefined) anchor = p;
      else {
        const list = removedAfter.get(anchor);
        if (list) list.push(m);
        else removedAfter.set(anchor, [m]);
      }
    }
    const kids: DiffNode[] = [];
    const removed = (list: number[] | undefined) => {
      for (const m of list ?? []) kids.push(leaf("removed", keyOf(A.tape, A.text, m), m, -1));
    };
    removed(removedAfter.get(-1));
    for (const m of gb.order) {
      if (truncated) break;
      const p = partnerOfB.get(m);
      const key = keyOf(B.tape, B.text, m);
      kids.push(p === undefined ? leaf("added", key, -1, m) : walk(p, m, key));
      removed(removedAfter.get(m));
    }
    return settle({ op: "inner", label, a, b, children: kids, reordered: moved || undefined, duplicates: dup || undefined });
  };

  const arrays = (a: number, b: number, label: DiffNode["label"]): DiffNode => {
    const ia: number[] = [];
    const ib: number[] = [];
    for (let c = a + 1; c < A.tape.skip[a]; c = A.tape.skip[c]) ia.push(c);
    for (let c = b + 1; c < B.tape.skip[b]; c = B.tape.skip[c]) ib.push(c);
    const kids: DiffNode[] = [];
    const item = (x: number, y: number) => {
      const node = walk(x, y, B.tape.ord[y]);
      if (A.tape.ord[x] !== B.tape.ord[y]) node.was = A.tape.ord[x];
      return node;
    };

    // an array of anything but such records keeps its order: steps in another order are other steps
    if (!looseA[a] && !looseB[b]) {
      const script = ia.length * ib.length > 0 ? myers(ia.map((x) => ha[x]), ib.map((y) => hb[y]), 4000) : null;
      if (!script && ia.length && ib.length) {
        positional++;
        const n = Math.max(ia.length, ib.length);
        for (let k = 0; k < n && !truncated; k++) {
          if (k >= ib.length) kids.push(leaf("removed", A.tape.ord[ia[k]], ia[k], -1));
          else if (k >= ia.length) kids.push(leaf("added", B.tape.ord[ib[k]], -1, ib[k]));
          else kids.push(item(ia[k], ib[k]));
        }
        return settle({ op: "inner", label, a, b, children: kids });
      }
      // runs of deletions and insertions between matches: pair the ones that are versions of each other
      const flush = (dels: number[], ins: number[]) => {
        let d = 0;
        let i = 0;
        for (const [x, y] of align(dels, ins)) {
          while (d < x) kids.push(leaf("removed", A.tape.ord[dels[d]], dels[d++], -1));
          while (i < y) kids.push(leaf("added", B.tape.ord[ins[i]], -1, ins[i++]));
          kids.push(item(dels[d++], ins[i++]));
        }
        while (d < dels.length) kids.push(leaf("removed", A.tape.ord[dels[d]], dels[d++], -1));
        while (i < ins.length) kids.push(leaf("added", B.tape.ord[ins[i]], -1, ins[i++]));
        dels.length = 0;
        ins.length = 0;
      };
      const dels: number[] = [];
      const ins: number[] = [];
      for (const step of script ?? [...ia.map((_, k) => ({ type: "delete" as const, a: k, b: 0 })), ...ib.map((_, k) => ({ type: "insert" as const, a: 0, b: k }))]) {
        if (truncated) break;
        if (step.type === "delete") dels.push(ia[step.a]);
        else if (step.type === "insert") ins.push(ib[step.b]);
        else {
          flush(dels, ins);
          kids.push(item(ia[step.a], ib[step.b]));
        }
      }
      flush(dels, ins);
      return settle({ op: "inner", label, a, b, children: kids });
    }

    // as a set, or by an identifying key: B's order, removed items after their predecessor
    const identity = (doc: Doc, hs: Uint32Array, x: number): string => {
      if (mode === "key" && options.key && doc.tape.kind[x] === OBJECT) {
        const v = memberValue(doc.tape, doc.text, x, options.key);
        if (v >= 0 && doc.tape.kind[v] > ARRAY) return `k:${doc.tape.kind[v]}:${doc.tape.kind[v] === NUMBER ? canonicalNumber(doc.text.slice(doc.tape.start[v], doc.tape.end[v])) : doc.text.slice(doc.tape.start[v], doc.tape.end[v])}`;
      }
      return `h:${hs[x]}`;
    };
    const pool = new Map<string, number[]>();
    for (const x of ia) {
      const id = identity(A, ha, x);
      const list = pool.get(id);
      if (list) list.push(x);
      else pool.set(id, [x]);
    }
    const partnerOfB = new Map<number, number>();
    const matchedA = new Set<number>();
    for (const y of ib) {
      const list = pool.get(identity(B, hb, y));
      if (list?.length) {
        const x = list.shift()!;
        partnerOfB.set(y, x);
        matchedA.add(x);
      }
    }
    const removedAfter = new Map<number, number[]>();
    let anchor = -1;
    const bOf = new Map([...partnerOfB].map(([y, x]) => [x, y]));
    for (const x of ia) {
      if (matchedA.has(x)) anchor = bOf.get(x)!;
      else {
        const list = removedAfter.get(anchor);
        if (list) list.push(x);
        else removedAfter.set(anchor, [x]);
      }
    }
    const removed = (list: number[] | undefined) => {
      for (const x of list ?? []) kids.push(leaf("removed", A.tape.ord[x], x, -1));
    };
    removed(removedAfter.get(-1));
    for (const y of ib) {
      if (truncated) break;
      const x = partnerOfB.get(y);
      kids.push(x === undefined ? leaf("added", B.tape.ord[y], -1, y) : item(x, y));
      removed(removedAfter.get(y));
    }
    return settle({ op: "inner", label, a, b, children: kids });
  };

  const root = walk(0, 0, null);
  return { root, changes, counts, reordered, duplicates, truncated, positional };
}

/* ───────── as rows to read ───────── */

export type DiffRow =
  | { type: "open"; node: DiffNode; depth: number; last: boolean; container: number }
  | { type: "close"; node: DiffNode; depth: number; last: boolean; container: number }
  | { type: "value"; node: DiffNode; depth: number; last: boolean; container: number }
  /** A line of a whole value that was added, removed or retyped. */
  | { type: "line"; node: DiffNode; side: "a" | "b"; text: string; depth: number; first: boolean; end: boolean; last: boolean; container: number }
  | { type: "gap"; id: string; count: number; depth: number; container: number };

const MAX_LINES = 400;

/**
 * The comparison as a document to read: containers with changes inside are
 * opened, runs of unchanged members fold into one line ("12 unchanged")
 * unless `open` has their id, and whole values that appeared or disappeared
 * are written out, a line per row.
 */
export function diffRows(cmp: Comparison, A: Doc, B: Doc, indent: string, open: ReadonlySet<string> = new Set()): DiffRow[] {
  const rows: DiffRow[] = [];
  const lines = (node: DiffNode, side: "a" | "b", depth: number, last: boolean, container: number) => {
    const doc = side === "a" ? A : B;
    const at = side === "a" ? node.a : node.b;
    const text = print(doc.tape, doc.text, indent, at).split("\n");
    const shown = text.length > MAX_LINES ? [...text.slice(0, MAX_LINES), `${indent}… ${(text.length - MAX_LINES).toLocaleString("en-US")} more lines`] : text;
    shown.forEach((line, k) => rows.push({ type: "line", node, side, text: line, depth, first: k === 0, end: k === shown.length - 1, last, container }));
  };
  const visit = (node: DiffNode, depth: number, last: boolean, id: string, container: number) => {
    if (node.op === "inner") {
      rows.push({ type: "open", node, depth, last, container });
      const kids = node.children ?? [];
      const here = rows.length - 1;
      let run: DiffNode[] = [];
      const flushRun = (index: number) => {
        if (!run.length) return;
        const gid = `${id}/${index}`;
        if (open.has(gid) || run.length === 1) run.forEach((c, k) => visit(c, depth + 1, index - run.length + k === kids.length - 1, `${id}/${index - run.length + k}`, here));
        else rows.push({ type: "gap", id: gid, count: run.length, depth: depth + 1, container: here });
        run = [];
      };
      kids.forEach((child, k) => {
        if (child.op === "same") run.push(child);
        else {
          flushRun(k);
          visit(child, depth + 1, k === kids.length - 1, `${id}/${k}`, here);
        }
      });
      flushRun(kids.length);
      rows.push({ type: "close", node, depth, last, container: here });
      return;
    }
    if (node.op === "added") return lines(node, "b", depth, last, container);
    if (node.op === "removed") return lines(node, "a", depth, last, container);
    if (node.op === "retyped" && (A.tape.kind[node.a] <= ARRAY || B.tape.kind[node.b] <= ARRAY)) {
      lines(node, "a", depth, false, container);
      return lines(node, "b", depth, last, container);
    }
    rows.push({ type: "value", node, depth, last, container });
  };
  visit(cmp.root, 0, true, "", -1);
  return rows;
}
