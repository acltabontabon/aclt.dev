import type { Tape } from "./tape";

/**
 * The structure lens reads the document as formatted lines without ever
 * writing it out: a row is a value (its opening line, for an open
 * container) or a container's closing line. Folded containers are one row.
 * Built from the tape in one pass, as typed arrays, so a document of a
 * hundred thousand lines folds and unfolds without a pause.
 */
export interface Rows {
  length: number;
  node: Int32Array;
  /** 1 for a container's closing line. */
  close: Uint8Array;
  /** The row of each value's opening line, or -1 when it is folded away. */
  rowOf: Int32Array;
}

export function buildRows(tape: Tape, isOpen: (node: number) => boolean): Rows {
  const cap = tape.count * 2 + 2;
  const node = new Int32Array(cap);
  const close = new Uint8Array(cap);
  const rowOf = new Int32Array(tape.count).fill(-1);
  const stack: number[] = [];
  let length = 0;
  let k = 0;
  while (k < tape.count) {
    while (stack.length && tape.skip[stack[stack.length - 1]] <= k) {
      node[length] = stack.pop()!;
      close[length++] = 1;
    }
    rowOf[k] = length;
    node[length++] = k;
    if (tape.kind[k] <= 1 && tape.size[k] > 0 && isOpen(k)) {
      stack.push(k);
      k++;
    } else k = tape.skip[k];
  }
  while (stack.length) {
    node[length] = stack.pop()!;
    close[length++] = 1;
  }
  return { length, node, close, rowOf };
}

/** The usual first look: everything open for an ordinary document, the first two levels of a big one. */
export function defaultOpen(tape: Tape, node: number): boolean {
  if (tape.count <= 4000) return true;
  return tape.depth[node] === 0 || (tape.depth[node] < 2 && tape.size[node] <= 2000);
}

/** The containers that must be open for a value to be seen. */
export function ancestors(tape: Tape, node: number): number[] {
  const out: number[] = [];
  for (let p = tape.parent[node]; p >= 0; p = tape.parent[p]) out.push(p);
  return out;
}

/**
 * Each value's line in the document written out in full (0-based): where
 * its opening line is, and where its closing bracket is. The line numbers
 * of the structure lens are the lines of what "copy formatted" copies.
 */
export function formattedLines(tape: Tape): { open: Uint32Array; close: Uint32Array; total: number } {
  const open = new Uint32Array(tape.count);
  const close = new Uint32Array(tape.count);
  const stack: number[] = [];
  let line = 0;
  for (let k = 0; k < tape.count; k++) {
    while (stack.length && tape.skip[stack[stack.length - 1]] <= k) close[stack.pop()!] = line++;
    open[k] = line++;
    if (tape.kind[k] <= 1 && tape.size[k] > 0) stack.push(k);
    else close[k] = open[k];
  }
  while (stack.length) close[stack.pop()!] = line++;
  return { open, close, total: line };
}

/**
 * The row an arrow key or page key lands on when asked for `row` from the
 * row `from`: closing lines aren't values, so they are stepped over in the
 * direction of travel (several in a row when brackets close together), and
 * back over at the end of the document, where there is nothing further.
 */
export function landing(rows: Rows, row: number, from: number): number {
  let k = Math.max(0, Math.min(rows.length - 1, row));
  if (row > from) while (k < rows.length - 1 && rows.close[k]) k++;
  while (k > 0 && rows.close[k]) k--;
  return k;
}
