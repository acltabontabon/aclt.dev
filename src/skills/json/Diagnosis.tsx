import { memo, useState } from "react";
import type { Analysis } from "./analyze";
import { count, size, type Note } from "./notes";
import type { Plan } from "./repair";
import { place, type Fix } from "./tape";
import { Stitches } from "./Marks";
import { Pack } from "./Specimen";
import j from "./json.module.css";

/**
 * The line over everything: is it valid, and what is it. For a broken
 * document: the first problem the strict parser met, where, in words, with
 * its repair when there is one a person can check; and, separately, the
 * treatment plan, every repair it would take, each marked certain or a
 * guess, applied only on request. Validation and repair never blur.
 */

interface Props {
  analysis: Analysis | null;
  text: string;
  busy: boolean;
  bytes: number;
  remark: string | null;
  canUndo: boolean;
  onUndo: () => void;
  onFix: (fix: Fix) => void;
  onPlan: (plan: Plan) => void;
  onShow: (from: number, to: number) => void;
  onNote: (note: Note) => void;
  onPlanAsked: () => void;
}

export const Diagnosis = memo(function Diagnosis({ analysis, text, busy, bytes, remark, canUndo, onUndo, onFix, onPlan, onShow, onNote, onPlanAsked }: Props) {
  const [open, setOpen] = useState(false);
  const [noteIndex, setNoteIndex] = useState(0);

  if (!analysis) {
    if (busy) {
      return (
        <div className={j.status} data-tone="busy" role="status">
          <span className={j.dot} aria-hidden="true" />
          <span className={j.verdict}>Reading {size(bytes)}, off the page so nothing waits for it…</span>
        </div>
      );
    }
    return remark ? (
      <div className={j.status} data-tone="quiet" role="status">
        <span className={j.dot} aria-hidden="true" />
        <span className={j.remark}>{remark}</span>
      </div>
    ) : null;
  }

  const undo = canUndo ? (
    <button type="button" className={j.act} onClick={onUndo}>
      undo
    </button>
  ) : null;

  if (analysis.ok) {
    const f = analysis.fingerprint!;
    const saving = f.bytes > 0 ? Math.round((1 - f.minified / f.bytes) * 100) : 0;
    const numbers = analysis.notes.filter((n) => n.code !== "duplicate-key").length;
    const dups = analysis.notes.length - numbers;
    return (
      <div className={j.statusBlock}>
        <div className={j.status} data-tone="ok" role="status">
          <span className={j.dot} aria-hidden="true" />
          <span className={j.verdict}>Valid JSON.</span>
          {remark && <span className={j.remark}>{remark}</span>}
          {undo}
          <span className={j.measure}>
            {saving > 0 && <Pack bytes={f.bytes} minified={f.minified} />}
            {size(f.bytes)}
            {saving > 0 ? (
              <>
                {" "}
                <span className={j.dim}>· minified</span> {size(f.minified)} <span className={j.dim}>(−{saving}%)</span>
              </>
            ) : (
              <span className={j.dim}> · already minified</span>
            )}{" "}
            <span className={j.dim}>· {count(f.lines, "line")}</span>
            {busy && <span className={j.dim}> · re-reading…</span>}
          </span>
        </div>
        {analysis.notes.length > 0 && (
          <p className={j.notesLine}>
            <span className={j.noteMark} aria-hidden="true">◆</span>
            {[numbers > 0 && `${count(numbers, "number")} JSON.parse would change`, dups > 0 && count(dups, "repeated key")].filter(Boolean).join(" · ")}
            <span className={j.dim}> — kept exactly as written here.</span>
            <button
              type="button"
              className={j.act}
              onClick={() => {
                const note = analysis.notes[noteIndex % analysis.notes.length];
                setNoteIndex((k) => k + 1);
                onNote(note);
              }}
            >
              {analysis.notes.length === 1 ? "show it" : `show ${noteIndex === 0 ? "the first" : "the next"}`}
            </button>
          </p>
        )}
      </div>
    );
  }

  const e = analysis.error!;
  const where = place(text, e.at);
  const plan = analysis.plan;
  const guesses = plan?.steps.filter((s) => s.guess).length ?? 0;
  return (
    <div className={j.statusBlock}>
      <div className={j.status} data-tone="error" role="status">
        <span className={j.dot} aria-hidden="true" />
        <span className={j.verdict}>{e.code === "empty" ? "Nothing to read." : "Not valid JSON."}</span>
        {remark && <span className={j.remark}>{remark}</span>}
        {undo}
      </div>
      {e.code !== "empty" && (
        <div className={j.problem}>
          <button type="button" className={j.where} onClick={() => onShow(e.at, Math.max(e.to, e.at + 1))}>
            line {where.line}, column {where.column}
          </button>
          <p className={j.message} role="alert">
            {e.message}
          </p>
          {e.hint && <p className={j.hint}>{e.hint}</p>}
          {e.fix && (
            <p className={j.fixLine}>
              <button type="button" className={j.fix} onClick={() => onFix(e.fix!)}>
                {e.fix.label}
              </button>
              {e.fix.guess && <span className={j.guess}>a guess: check it</span>}
            </p>
          )}
        </div>
      )}
      {plan ? (
        plan.steps.length > 1 || (plan.steps.length === 1 && plan.text === null) || plan.stuck ? (
          <div className={j.plan}>
            <p className={j.planHead}>
              <button type="button" className={j.disclose} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                <span aria-hidden="true">{open ? "▾" : "▸"}</span> treatment plan
              </button>
              <Stitches steps={plan.steps} stuck={plan.text === null} />
              <span className={j.dim}>
                {plan.text
                  ? `${count(plan.steps.length, "repair")} make it valid${guesses ? `; ${guesses === plan.steps.length ? (guesses === 1 ? "it is a guess" : "all are guesses") : `${guesses} ${guesses === 1 ? "is a guess" : "are guesses"}`}` : ", none of them guesses"}.`
                  : plan.long
                    ? `More than ${count(plan.steps.length, "repair")} needed. This one may need a person.`
                    : plan.steps.length
                      ? `${count(plan.steps.length, "repair")}, then a problem with no safe repair.`
                      : "A problem with no safe repair."}
              </span>
            </p>
            {open && (
              <>
                <ol className={j.steps}>
                  {plan.steps.map((s, k) => (
                    <li key={k} data-guess={s.guess || undefined}>
                      <button type="button" className={j.stepWhere} onClick={() => onShow(s.at, Math.max(s.to, s.at + 1))}>
                        {s.line}:{s.column}
                      </button>
                      <span className={j.stepWhat}>
                        {s.label}
                        {s.guess && <span className={j.guess}>guess</span>}
                      </span>
                      {s.after ? (
                        <span className={j.stepDiff}>
                          <span className={j.was}>{s.before}</span>
                          <span className={j.dim}> → </span>
                          <span className={j.now}>{s.after}</span>
                        </span>
                      ) : (
                        <span className={j.stepDiff}>{s.message}</span>
                      )}
                    </li>
                  ))}
                  {plan.stuck && (
                    <li data-stuck>
                      <button type="button" className={j.stepWhere} onClick={() => onShow(plan.stuck!.at, plan.stuck!.to)}>
                        {plan.stuck.line}:{plan.stuck.column}
                      </button>
                      <span className={j.stepWhat}>no safe repair</span>
                      <span className={j.stepDiff}>{plan.stuck.message}</span>
                    </li>
                  )}
                </ol>
                {plan.text && (
                  <p className={j.fixLine}>
                    <button type="button" className={j.fix} onClick={() => onPlan(plan)}>
                      apply all {plan.steps.length} repairs
                    </button>
                    <span className={j.dim}>Nothing changes until you do; undo takes it back.</span>
                  </p>
                )}
              </>
            )}
          </div>
        ) : null
      ) : (
        <p className={j.planHead}>
          <button type="button" className={j.disclose} onClick={onPlanAsked}>
            ▸ work out a treatment plan
          </button>
          <span className={j.dim}>A big document: the plan reads it again for every repair.</span>
        </p>
      )}
    </div>
  );
});
