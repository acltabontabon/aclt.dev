import { OBJECT, type Tape } from "./tape";

/**
 * Writes a value back out from the tape. Every key, string and number is
 * copied from the source exactly as it was written; only the whitespace
 * between them is decided here. An empty indent minifies.
 */
export function print(tape: Tape, text: string, indent: string, root = 0): string {
  if (tape.count === 0) return "";
  const parts: string[] = [];
  const nl = indent ? "\n" : "";
  const colon = indent ? ": " : ":";
  const pads: string[] = [""];
  const pad = (d: number) => {
    while (pads.length <= d) pads.push(pads[pads.length - 1] + indent);
    return pads[d];
  };
  const base = tape.depth[root];
  const stack: number[] = [];
  const close = (c: number) => {
    parts.push(nl, pad(tape.depth[c] - base), tape.kind[c] === OBJECT ? "}" : "]");
  };
  const stop = tape.skip[root];
  for (let k = root; k < stop; k++) {
    while (stack.length && tape.skip[stack[stack.length - 1]] <= k) close(stack.pop()!);
    if (k !== root) {
      if (tape.ord[k] > 0) parts.push(",");
      parts.push(nl, pad(tape.depth[k] - base));
      if (tape.key[k] >= 0) parts.push(text.slice(tape.key[k], tape.keyEnd[k]), colon);
    }
    const kind = tape.kind[k];
    if (kind <= 1) {
      if (tape.size[k] === 0) parts.push(kind === OBJECT ? "{}" : "[]");
      else {
        parts.push(kind === OBJECT ? "{" : "[");
        stack.push(k);
      }
    } else parts.push(text.slice(tape.start[k], tape.end[k]));
  }
  while (stack.length) close(stack.pop()!);
  return parts.join("");
}

export type Indent = "2" | "4" | "tab";
export const INDENTS: Record<Indent, string> = { "2": "  ", "4": "    ", tab: "\t" };

/** The indentation a document already uses, if it is formatted at all. */
export function detectIndent(text: string): Indent | null {
  const m = /\n([ \t]+)\S/.exec(text.slice(0, 20_000));
  if (!m) return null;
  if (m[1][0] === "\t") return "tab";
  return m[1].length >= 4 ? "4" : "2";
}
