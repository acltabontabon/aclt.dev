import { fingerprint, notes, type Fingerprint, type Note } from "./notes";
import { plan, type Plan } from "./repair";
import { strata, type Strata } from "./strata-core";
import { parse, type Diagnostic, type Tape } from "./tape";

/**
 * Everything the workbench knows about one payload, worked out in one go:
 * the tape, and either its fingerprint, notes and anatomy, or what is
 * wrong with it and the treatment plan. Runs on the page for ordinary
 * payloads and in a worker for big ones; it is the same function either
 * way, and nothing it touches leaves the tab.
 */
export interface Analysis {
  ok: boolean;
  tape: Tape;
  bom: boolean;
  error: Diagnostic | null;
  plan: Plan | null;
  fingerprint: Fingerprint | null;
  notes: Note[];
  strata: Strata;
  ms: number;
}

/** A treatment plan re-reads the document once per repair: past this size it waits to be asked for. */
export const PLAN_LIMIT = 1024 * 1024;

export function analyze(text: string, withPlan = text.length <= PLAN_LIMIT): Analysis {
  const started = performance.now();
  const result = parse(text);
  if (result.ok) {
    return {
      ok: true,
      tape: result.tape,
      bom: result.bom,
      error: null,
      plan: null,
      fingerprint: fingerprint(result.tape, text, result.bom),
      notes: notes(result.tape, text),
      strata: strata(result.tape),
      ms: performance.now() - started,
    };
  }
  const stop = Math.max(result.error.at, result.tape.count ? result.tape.end[0] : 0);
  const extent = text.length ? Math.max(0.02, Math.min(1, stop / text.length)) : 0;
  return {
    ok: false,
    tape: result.tape,
    bom: result.bom,
    error: result.error,
    plan: withPlan ? plan(text) : null,
    fingerprint: null,
    notes: [],
    strata: strata(result.tape, extent),
    ms: performance.now() - started,
  };
}

/** The typed arrays in an analysis, to hand over from a worker without copying. */
export function buffers(a: Analysis): ArrayBuffer[] {
  const t = a.tape;
  const s = a.strata;
  return [t.kind, t.start, t.end, t.key, t.keyEnd, t.parent, t.skip, t.depth, t.size, t.ord, s.x0, s.x1, s.kx, ...s.byDepth].map((x) => x.buffer as ArrayBuffer);
}
