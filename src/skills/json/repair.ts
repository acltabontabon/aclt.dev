import { applyEdits, parse, place, type Diagnostic, type Edit, type Fix } from "./tape";

/**
 * The treatment plan: what it would take to make a broken document valid,
 * found by asking the strict parser again and again. Each time it stops,
 * its own suggested repair is applied to a copy and the copy is read again,
 * until it is valid or the parser stops somewhere it has nothing safe to
 * suggest. Nothing here touches the visitor's text; the plan is shown,
 * step by step, and applied only when they say so. Each step keeps the
 * parser's honesty about whether its repair is certain or a guess.
 */

export interface Step {
  code: string;
  message: string;
  hint?: string;
  label: string;
  guess: boolean;
  /** Where it was found, mapped back into the visitor's original text. */
  at: number;
  to: number;
  line: number;
  column: number;
  /** One line of the document before and after this repair. */
  before: string;
  after: string;
}

export interface Plan {
  steps: Step[];
  /** The repaired document, when the plan ends in a valid one. */
  text: string | null;
  /** Where the plan had to stop: a problem with no safe repair. */
  stuck: (Diagnostic & { line: number; column: number }) | null;
  /** True when it gave up counting. */
  long: boolean;
}

/** Maps an offset in the text after `edits` back to the text before them. */
function unmap(edits: readonly Edit[], offset: number): number {
  const sorted = [...edits].sort((a, b) => a.from - b.from);
  let delta = 0;
  for (const e of sorted) {
    const from = e.from + delta;
    if (offset < from) return offset - delta;
    if (offset < from + e.insert.length) return e.from;
    delta += e.insert.length - (e.to - e.from);
  }
  return offset - delta;
}

function lineAround(text: string, at: number, width = 64): { line: string; start: number } {
  const s = text.lastIndexOf("\n", at - 1) + 1;
  let e = text.indexOf("\n", at);
  if (e < 0) e = text.length;
  let from = s;
  let to = e;
  if (to - from > width) {
    from = Math.max(s, at - Math.floor(width / 2));
    to = Math.min(e, from + width);
  }
  return { line: (from > s ? "…" : "") + text.slice(from, to).replace(/\t/g, "  ") + (to < e ? "…" : ""), start: from };
}

/** The line a fix changes, before and after, trimmed to its neighbourhood. */
function preview(text: string, fix: Fix): { before: string; after: string } {
  const first = Math.min(...fix.edits.map((e) => e.from));
  const last = Math.max(...fix.edits.map((e) => e.to));
  if (fix.edits.some((e) => e.insert.includes("\n")) || text.slice(first, last).includes("\n")) {
    return { before: lineAround(text, first).line.trim(), after: "" };
  }
  const fixed = applyEdits(text, fix.edits);
  const before = lineAround(text, first).line;
  const after = lineAround(fixed, first).line;
  return { before: before.trim(), after: after.trim() };
}

export function plan(original: string, maxSteps = Math.max(8, Math.min(200, Math.floor(8_000_000 / Math.max(1, original.length))))): Plan {
  const steps: Step[] = [];
  const history: Edit[][] = [];
  let text = original;
  let previous = "";
  const back = (offset: number) => {
    let o = offset;
    for (let k = history.length - 1; k >= 0; k--) o = unmap(history[k], o);
    return o;
  };
  for (let n = 0; n <= maxSteps; n++) {
    const result = parse(text);
    if (result.ok) return { steps, text, stuck: null, long: false };
    const d = result.error;
    const at = back(d.at);
    const to = Math.max(at, back(d.to));
    const where = place(original, at);
    const signature = `${d.code}@${d.at}`;
    if (!d.fix || n === maxSteps || signature === previous) {
      return { steps, text: null, stuck: d.fix && n === maxSteps ? null : { ...d, at, to, ...where }, long: n === maxSteps };
    }
    previous = signature;
    steps.push({ code: d.code, message: d.message, hint: d.hint, label: d.fix.label, guess: d.fix.guess, at, to, ...where, ...preview(text, d.fix) });
    history.push(d.fix.edits);
    text = applyEdits(text, d.fix.edits);
  }
  return { steps, text: null, stuck: null, long: true };
}
