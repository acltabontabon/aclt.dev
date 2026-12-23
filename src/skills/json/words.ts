import type { Analysis } from "./analyze";

/**
 * The Rehabilitation Center's bedside manner: one short line over the
 * facts, chosen by what actually happened, never in place of a diagnosis.
 * Deterministic, so the same payload always gets the same remark.
 */

export type Event = "formatted" | "minified" | "repaired" | "repaired-guessing" | "cleared" | "fixed" | "undone" | null;

export function remark(analysis: Analysis | null, event: Event): string | null {
  if (event === "cleared") return "No data was harmed during rehabilitation.";
  if (!analysis) return null;
  if (!analysis.ok) {
    const steps = analysis.plan?.steps.length ?? 0;
    if (analysis.error?.code === "several-documents") return "Admitted as a group.";
    if (steps > 4) return "Admitted in critical condition.";
    if (analysis.plan?.text && steps <= 1) return "Admitted for observation.";
    return "Admitted in critical condition.";
  }
  if (event === "formatted") return "Your brackets are back on speaking terms.";
  if (event === "minified") return "Minified. Emotionally unavailable.";
  if (event === "repaired") return "Discharged with all properties intact.";
  if (event === "repaired-guessing") return "Discharged, with some educated guesses. Check them.";
  if (event === "fixed") return "The commas have been located.";
  const f = analysis.fingerprint!;
  const tape = analysis.tape;
  if (analysis.notes.some((n) => n.code === "duplicate-key")) return "Valid JSON. Questionable architecture.";
  if (tape.kind[0] > 1) return "A whole document for one value. Bold.";
  if (tape.size[0] === 0) return "Admitted with nothing. Discharged with nothing.";
  if (f.depth >= 10) return "The nesting has become a lifestyle.";
  if (analysis.notes.some((n) => n.code === "unsafe-integer" || n.code === "precision")) return "Structurally sound. Numerically delicate.";
  if (f.widest >= 80) return "Somewhere, a DTO is crying.";
  if (f.bytes > 2 * 1024 * 1024) return "A large patient. Stable, though.";
  return f.bytes % 3 === 0 ? "Structurally sound. Emotionally questionable." : "The payload is stable.";
}

export function compareRemark(identical: boolean, rewritten: number, changes: number): string {
  if (identical) return "Structurally identical. Emotionally, who knows.";
  if (!changes) return rewritten ? "Same values, different handwriting." : "Same contents, different seating.";
  if (changes > 200) return "A significant change in the patient's condition.";
  return "Changes in the patient's condition.";
}
