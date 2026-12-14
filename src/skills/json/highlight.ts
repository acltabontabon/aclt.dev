/**
 * Colour for one line of JSON, read on its own. A JSON string can't span
 * lines, so a line is enough to know what every character is, even in a
 * broken document; a block comment that does span lines is simply coloured
 * as whatever it looks like. The text is never changed, only split into
 * spans, and it is always rendered as text, never as markup.
 */

export type Token = "key" | "string" | "number" | "literal" | "punct" | "comment" | "plain";

export interface Span {
  from: number;
  to: number;
  token: Token;
}

/** Past this many characters a line is drawn plain: colouring it would cost more than it tells. */
export const COLOR_LIMIT = 2000;

const RE = /("(?:[^"\\\n]|\\.)*"?)(\s*:)?|(-?\d[\d.eE+-]*)|\b(true|false|null)\b|([{}[\],:])|(\/\/.*|\/\*.*?(?:\*\/|$))/g;

export function tokenize(line: string): Span[] {
  const spans: Span[] = [];
  const limit = Math.min(line.length, COLOR_LIMIT);
  const head = line.slice(0, limit);
  let last = 0;
  RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RE.exec(head))) {
    if (m[0] === "") {
      RE.lastIndex++;
      continue;
    }
    if (m.index > last) spans.push({ from: last, to: m.index, token: "plain" });
    const at = m.index;
    if (m[1] !== undefined) {
      spans.push({ from: at, to: at + m[1].length, token: m[2] ? "key" : "string" });
      if (m[2]) spans.push({ from: at + m[1].length, to: at + m[0].length, token: "punct" });
    } else if (m[3]) spans.push({ from: at, to: at + m[0].length, token: "number" });
    else if (m[4]) spans.push({ from: at, to: at + m[0].length, token: "literal" });
    else if (m[5]) spans.push({ from: at, to: at + m[0].length, token: "punct" });
    else spans.push({ from: at, to: at + m[0].length, token: "comment" });
    last = at + m[0].length;
  }
  if (last < line.length) spans.push({ from: last, to: line.length, token: "plain" });
  return spans;
}

export interface Decoration {
  from: number;
  to: number;
  className: string;
}

export interface Piece {
  text: string;
  token: Token;
  classes: string[];
}

/** Splits a line at every token and decoration boundary, so each piece is one token with the decorations over it. */
export function paint(line: string, spans: readonly Span[], decorations: readonly Decoration[]): Piece[] {
  if (decorations.length === 0) return spans.map((s) => ({ text: line.slice(s.from, s.to), token: s.token, classes: [] }));
  const cuts = new Set<number>([0, line.length]);
  for (const s of spans) cuts.add(s.from).add(s.to);
  for (const d of decorations) {
    cuts.add(Math.max(0, Math.min(line.length, d.from)));
    cuts.add(Math.max(0, Math.min(line.length, d.to)));
  }
  const points = [...cuts].sort((a, b) => a - b);
  const pieces: Piece[] = [];
  let si = 0;
  for (let k = 0; k < points.length - 1; k++) {
    const from = points[k];
    const to = points[k + 1];
    if (to <= from) continue;
    while (si < spans.length - 1 && spans[si].to <= from) si++;
    const token = spans[si] && spans[si].from <= from ? spans[si].token : "plain";
    const classes = decorations.filter((d) => d.from <= from && d.to >= to && d.to > d.from).map((d) => d.className);
    pieces.push({ text: line.slice(from, to), token, classes });
  }
  // zero-width decorations (a caret where something is missing) sit at their offset
  for (const d of decorations) {
    if (d.from === d.to) {
      let at = 0;
      let index = 0;
      while (index < pieces.length && at + pieces[index].text.length <= d.from && at + pieces[index].text.length < line.length) {
        at += pieces[index].text.length;
        index++;
      }
      if (d.from >= line.length) pieces.push({ text: "", token: "plain", classes: [d.className] });
      else if (at === d.from) pieces.splice(index, 0, { text: "", token: "plain", classes: [d.className] });
    }
  }
  return pieces;
}

/**
 * Characters that change how surrounding text is displayed (bidirectional
 * overrides and isolates, zero-width joiners) are shown as what they are,
 * so a value can't disguise itself or its neighbours.
 */
export const INVISIBLE = /[\u202a-\u202e\u2066-\u2069\u200e\u200f\u200b-\u200d\u2060\ufeff]/g;

export function reveal(text: string): (string | { mark: string })[] {
  if (!INVISIBLE.test(text)) return [text];
  INVISIBLE.lastIndex = 0;
  const out: (string | { mark: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(INVISIBLE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    out.push({ mark: `U+${m[0].charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}` });
    last = m.index! + 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
